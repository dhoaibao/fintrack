import {
  addMonths,
  amountDue,
  debtPercent,
  idSchema,
  lastDayOf,
  monthOf,
  nextDueOn,
  paidForCycle,
  simulateDebts,
  strategyOrder,
  type CreateDebtInput,
  type Debt,
  type DebtPaymentInput,
  type DebtPlanInput,
  type DebtsView,
  type DebtStrategy,
  type SimulatedDebt,
  type UpdateDebtInput,
  type Wallet,
} from '@fintrack/shared';
import {
  HttpStatus,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import { AppError } from '../common/errors/app-error.js';
import { DB } from '../database/tokens.js';
import type { Db, Tx } from '../database/types.js';
import { runInWorkspace } from '../database/workspace-scope.js';
import { TransactionService } from '../transaction/transaction.service.js';
import { WALLET_ARCHIVED, WalletService } from '../wallet/wallet.service.js';
import { WorkspaceAccessService } from '../workspace/workspace-access.service.js';
import { debtPayments, debts, debtSettings } from './debt.schema.js';

type DebtRow = typeof debts.$inferSelect;
type LastPayment = Debt['lastPayment'];

const DEFAULT_PLAN: DebtPlanInput = { strategy: 'avalanche', extraAmount: 0n };

function invalid(path: string, message: string): AppError {
  return new AppError(
    'VALIDATION_FAILED',
    HttpStatus.BAD_REQUEST,
    'Request validation failed',
    [{ path: path.split('.'), message }],
  );
}

function conflict(message: string): AppError {
  return new AppError('CONFLICT', HttpStatus.CONFLICT, message);
}

function isUniqueViolation(error: unknown): boolean {
  const direct = (error as { code?: unknown } | null)?.code;
  const wrapped = (error as { cause?: { code?: unknown } } | null)?.cause?.code;
  return direct === '23505' || wrapped === '23505';
}

/** Overpaying reads as nothing owed. */
function atLeastZero(amount: bigint): bigint {
  return amount > 0n ? amount : 0n;
}

/** What each kind of debt may change, and what it may not clear (ADR-037). */
const KIND_FIELDS = {
  credit_card: {
    never: ['lender', 'principal'],
    required: ['minPayment', 'dueDay'],
  },
  installment: {
    never: ['statementDay'],
    required: ['lender', 'minPayment', 'dueDay'],
  },
  personal: { never: ['statementDay'], required: [] },
} as const;

/**
 * Debts (ADR-037): the owner writes them and records payments, members read.
 * What is owed is worked out here from `owed_base` and the ledger. A write locks
 * the debt's row, so two payments cannot both pass the check of what is owed.
 */
@Injectable()
export class DebtService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly workspaceAccess: WorkspaceAccessService,
    private readonly walletService: WalletService,
    private readonly transactionService: TransactionService,
  ) {}

  private async requireOwner(workspaceId: string, userId: string) {
    if (!(await this.workspaceAccess.isOwner(userId, workspaceId))) {
      throw new AppError(
        'FORBIDDEN',
        HttpStatus.FORBIDDEN,
        'Only the owner may change debts',
      );
    }
  }

  private async todayIn(timezone: string): Promise<string> {
    const result = await this.db.execute(sql`
      select to_char(statement_timestamp() at time zone ${timezone}, 'YYYY-MM-DD') as today
    `);
    const row = result.rows[0] as { today: string } | undefined;
    if (!row) throw new Error('Failed to read the workspace day');
    return row.today;
  }

  /** The debt, locked until the transaction ends. A deleted one is gone. */
  private async lockDebt(
    tx: Tx,
    workspaceId: string,
    debtId: string,
  ): Promise<DebtRow> {
    const id = idSchema.safeParse(debtId);
    if (!id.success) throw new NotFoundException();
    const [row] = await tx
      .select()
      .from(debts)
      .where(
        and(
          eq(debts.workspaceId, workspaceId),
          eq(debts.id, id.data),
          isNull(debts.deletedAt),
        ),
      )
      .for('update');
    if (!row) throw new NotFoundException();
    return row;
  }

  /** The ids of the payment transactions of each loan of `debtIds`. */
  private async paymentLinks(
    reader: Db | Tx,
    workspaceId: string,
    debtIds: readonly string[],
  ): Promise<Map<string, string>> {
    if (debtIds.length === 0) return new Map();
    const rows = await reader
      .select({
        transactionId: debtPayments.transactionId,
        debtId: debtPayments.debtId,
      })
      .from(debtPayments)
      .where(
        and(
          eq(debtPayments.workspaceId, workspaceId),
          inArray(debtPayments.debtId, [...debtIds]),
        ),
      );
    return new Map(rows.map((row) => [row.transactionId, row.debtId]));
  }

  /** What a loan's live payments add up to. */
  private async paidOnLoan(
    tx: Tx,
    workspaceId: string,
    debtId: string,
    timezone: string,
  ): Promise<bigint> {
    const links = await this.paymentLinks(tx, workspaceId, [debtId]);
    const live = await this.transactionService.listLiveExpensesAmong(
      workspaceId,
      [...links.keys()],
      timezone,
      tx,
    );
    return live.reduce((sum, payment) => sum + payment.amount, 0n);
  }

  /**
   * What stands between `owed_base` and what is owed: a card wallet's balance,
   * which is added back to the base, or a loan's payments.
   */
  private async ledgerPart(
    tx: Tx,
    workspaceId: string,
    debt: { id: string; walletId: string | null },
    timezone: string,
  ): Promise<bigint> {
    return debt.walletId === null
      ? this.paidOnLoan(tx, workspaceId, debt.id, timezone)
      : this.walletService.balanceOf(workspaceId, debt.walletId, tx);
  }

  /** Of one debt, before zero is applied. */
  private async owedOf(
    tx: Tx,
    row: DebtRow,
    timezone: string,
  ): Promise<bigint> {
    const part = await this.ledgerPart(tx, row.workspaceId, row, timezone);
    return atLeastZero(row.owedBase - part);
  }

  private async planOf(workspaceId: string): Promise<DebtPlanInput> {
    const [row] = await this.db
      .select({
        strategy: debtSettings.strategy,
        extraAmount: debtSettings.extraAmount,
      })
      .from(debtSettings)
      .where(eq(debtSettings.workspaceId, workspaceId));
    return row ?? DEFAULT_PLAN;
  }

  /**
   * The workspaces that may have a reminder due. This is the module's one query
   * across workspaces (ADR-034), so it reads their ids only.
   */
  async workspacesWithDueDebts(): Promise<string[]> {
    const rows = await this.db
      .selectDistinct({ workspaceId: debts.workspaceId })
      .from(debts)
      .where(and(isNull(debts.deletedAt), isNotNull(debts.dueDay)))
      .orderBy(asc(debts.workspaceId));
    return rows.map((row) => row.workspaceId);
  }

  /** What a reminder needs of each live debt that has a due day (ADR-038). */
  async dueList(workspaceId: string): Promise<{
    /** The day of the workspace that the due dates count from. */
    today: string;
    debts: {
      debtId: string;
      name: string;
      kind: Debt['kind'];
      dueOn: string;
      /** Zero once nothing is owed. */
      amount: bigint;
      paid: boolean;
    }[];
  }> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const { today, read } = await this.readAll(validWorkspaceId);
    return {
      today,
      debts: read.flatMap(({ debt }) =>
        debt.nextDueOn === null
          ? []
          : [
              {
                debtId: debt.id,
                name: debt.name,
                kind: debt.kind,
                dueOn: debt.nextDueOn,
                amount: amountDue(debt.kind, debt.owed, debt.minPayment),
                paid: debt.paidThisCycle,
              },
            ],
      ),
    };
  }

  /** Every live debt with its figures, in the order of creation. */
  private async readAll(workspaceId: string) {
    const timezone = await this.workspaceAccess.getTimezone(workspaceId);
    const today = await this.todayIn(timezone);
    const [rows, wallets] = await Promise.all([
      this.db
        .select()
        .from(debts)
        .where(and(eq(debts.workspaceId, workspaceId), isNull(debts.deletedAt)))
        .orderBy(asc(debts.createdAt), asc(debts.id)),
      this.walletService.listWithBalances(workspaceId),
    ]);

    const walletById = new Map(wallets.map((wallet) => [wallet.id, wallet]));
    const links = await this.paymentLinks(
      this.db,
      workspaceId,
      rows.filter((row) => row.walletId === null).map((row) => row.id),
    );
    const [loanPayments, cardPayments] = await Promise.all([
      this.transactionService.listLiveExpensesAmong(
        workspaceId,
        [...links.keys()],
        timezone,
      ),
      this.transactionService.listTransfersInto(
        workspaceId,
        rows.flatMap((row) => row.walletId ?? []),
        timezone,
      ),
    ]);

    const read = rows.map((row) =>
      this.readDebt(
        row,
        walletById,
        // Newest first, in both lists.
        row.walletId === null
          ? loanPayments.filter((payment) => links.get(payment.id) === row.id)
          : cardPayments
              .filter((payment) => payment.toWalletId === row.walletId)
              .map((payment) => ({ ...payment, categoryId: null })),
        today,
      ),
    );
    return { today, timezone, rows, read };
  }

  /**
   * What was owed in all at the end of each of `months` but the last, whose
   * point is what is owed now (ADR-069). An earlier one counts the live debts
   * made by then, each worked out as today from the ledger up to its end.
   */
  async owedHistory(
    workspaceId: string,
    months: readonly string[],
  ): Promise<{ month: string; owed: bigint }[]> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const { timezone, rows, read } = await this.readAll(validWorkspaceId);
    const dayIn = new Intl.DateTimeFormat('en-CA', { timeZone: timezone });
    // `read` holds the debts in the order of `rows`.
    const made = rows.map((row, index) => ({
      row,
      madeOn: dayIn.format(row.createdAt),
      ...read[index]!,
    }));

    const history: { month: string; owed: bigint }[] = [];
    for (const month of months.slice(0, -1)) {
      const end = lastDayOf(month);
      const live = made.filter((each) => each.madeOn <= end);
      const balances = live.some((each) => each.row.walletId !== null)
        ? await this.walletService.balancesBefore(
            validWorkspaceId,
            `${addMonths(month, 1)}-01`,
            timezone,
          )
        : new Map<string, bigint>();
      let owed = 0n;
      for (const { row, payments } of live) {
        const part = row.walletId
          ? (balances.get(row.walletId) ?? 0n)
          : payments
              .filter((payment) => payment.day <= end)
              .reduce((sum, payment) => sum + payment.amount, 0n);
        owed += atLeastZero(row.owedBase - part);
      }
      history.push({ month, owed });
    }
    return [
      ...history,
      {
        month: months.at(-1)!,
        owed: read.reduce((sum, { debt }) => sum + debt.owed, 0n),
      },
    ];
  }

  async view(workspaceId: string): Promise<DebtsView> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const [{ today, read }, plan] = await Promise.all([
      this.readAll(validWorkspaceId),
      this.planOf(validWorkspaceId),
    ]);

    const simulated: SimulatedDebt[] = read.map(({ debt }) => ({
      id: debt.id,
      kind: debt.kind,
      owed: debt.owed,
      aprBps: debt.aprBps,
      minimum: debt.minPayment,
    }));
    const simulate = (strategy: DebtStrategy, extra: bigint) =>
      simulateDebts({ debts: simulated, strategy, extra, today });
    const results = {
      avalanche: simulate('avalanche', plan.extraAmount),
      snowball: simulate('snowball', plan.extraAmount),
    };
    const chosen = results[plan.strategy];

    const byId = new Map(read.map(({ debt }) => [debt.id, debt]));
    const ordered = strategyOrder(
      read.map(({ debt }) => debt),
      plan.strategy,
    );
    const owing = ordered.map((debt, index) => ({ ...debt, rank: index + 1 }));
    const paidOff = [...byId.values()].filter((debt) => debt.owed === 0n);

    const resultOf = (result: typeof chosen) => ({
      order: result.order,
      debtFreeMonth: result.debtFreeMonth,
      months: result.months,
      totalInterest: result.totalInterest,
    });

    return {
      debts: [...owing, ...paidOff],
      totals: {
        owed: owing.reduce((sum, debt) => sum + debt.owed, 0n),
        minPayment: owing.reduce(
          (sum, debt) => sum + (debt.minPayment ?? 0n),
          0n,
        ),
        paidThisMonth: read.reduce(
          (sum, { payments }) =>
            sum +
            payments
              .filter((payment) => monthOf(payment.day) === monthOf(today))
              .reduce((paid, payment) => paid + payment.amount, 0n),
          0n,
        ),
      },
      plan,
      strategies: {
        avalanche: resultOf(results.avalanche),
        snowball: resultOf(results.snowball),
      },
      projection: chosen.projection,
      monthsWithoutExtra: simulate(plan.strategy, 0n).months,
    };
  }

  /** One debt with its figures; `payments` are newest first. */
  private readDebt(
    row: DebtRow,
    walletById: ReadonlyMap<string, Wallet>,
    payments: { amount: bigint; day: string; categoryId: string | null }[],
    today: string,
  ): { debt: Debt; payments: typeof payments } {
    const wallet = row.walletId ? walletById.get(row.walletId) : undefined;
    const part = row.walletId
      ? (wallet?.balance ?? 0n)
      : payments.reduce((sum, payment) => sum + payment.amount, 0n);
    const owed = atLeastZero(row.owedBase - part);
    const latest = payments[0];
    const lastPayment: LastPayment = latest
      ? {
          amount: latest.amount,
          date: latest.day,
          categoryId: latest.categoryId,
        }
      : null;
    const creditLimit = wallet?.creditLimit ?? null;
    const whole = row.walletId ? creditLimit : row.principal;

    return {
      payments,
      debt: {
        id: row.id,
        kind: row.kind,
        name: row.name,
        icon: row.icon,
        lender: row.lender,
        walletId: row.walletId,
        principal: row.principal,
        creditLimit,
        owed,
        aprBps: row.aprBps,
        minPayment: row.minPayment,
        statementDay: row.statementDay,
        dueDay: row.dueDay,
        nextDueOn: row.dueDay === null ? null : nextDueOn(row.dueDay, today),
        paidThisCycle:
          row.dueDay !== null &&
          paidForCycle(latest?.day ?? null, row.dueDay, today),
        percent: whole === null ? 0 : debtPercent(row.kind, owed, whole),
        rank: null,
        lastPayment,
      },
    };
  }

  async create(
    workspaceId: string,
    userId: string,
    input: CreateDebtInput,
  ): Promise<DebtsView> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    await this.requireOwner(validWorkspaceId, userId);

    try {
      await runInWorkspace(this.db, validWorkspaceId, async (tx) => {
        const walletId =
          input.kind === 'credit_card'
            ? await this.cardWallet(tx, validWorkspaceId, input)
            : null;
        // A card keeps what is owed as the wallet stands now; a new loan has
        // no payment yet.
        const part = walletId
          ? await this.walletService.balanceOf(validWorkspaceId, walletId, tx)
          : 0n;

        await tx.insert(debts).values({
          workspaceId: validWorkspaceId,
          kind: input.kind,
          name: input.name,
          icon: input.icon,
          aprBps: input.aprBps,
          owedBase: input.owed + part,
          walletId,
          ...(input.kind === 'credit_card'
            ? {
                minPayment: input.minPayment,
                statementDay: input.statementDay,
                dueDay: input.dueDay,
              }
            : {
                lender: input.lender ?? null,
                principal: input.principal,
                minPayment: input.minPayment ?? null,
                dueDay: input.dueDay ?? null,
              }),
          createdBy: userId,
        });
      });
    } catch (error) {
      // Another request took the wallet first.
      if (isUniqueViolation(error)) {
        throw conflict('Another debt uses this wallet');
      }
      throw error;
    }
    return this.view(validWorkspaceId);
  }

  /** The wallet of a new card: a free credit wallet, or a new one. */
  private async cardWallet(
    tx: Tx,
    workspaceId: string,
    input: Extract<CreateDebtInput, { kind: 'credit_card' }>,
  ): Promise<string> {
    if (input.newWallet) {
      return this.walletService.createIn(tx, workspaceId, {
        type: 'credit',
        name: input.newWallet.name,
        openingBalance: 0n,
        creditLimit: input.newWallet.creditLimit,
      });
    }
    const walletId = input.walletId!;
    const named = await this.walletService.findForWrite(
      workspaceId,
      [walletId],
      tx,
    );
    const wallet = named.get(walletId);
    if (!wallet)
      throw invalid('walletId', 'Wallet does not exist in workspace');
    if (wallet.archived) throw invalid('walletId', WALLET_ARCHIVED);
    if (wallet.type !== 'credit') {
      throw invalid('walletId', 'A card needs a credit wallet');
    }
    const [taken] = await tx
      .select({ id: debts.id })
      .from(debts)
      .where(
        and(
          eq(debts.workspaceId, workspaceId),
          eq(debts.walletId, walletId),
          isNull(debts.deletedAt),
        ),
      );
    if (taken) throw conflict('Another debt uses this wallet');
    return walletId;
  }

  async update(
    workspaceId: string,
    userId: string,
    debtId: string,
    input: UpdateDebtInput,
  ): Promise<DebtsView> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    await this.requireOwner(validWorkspaceId, userId);
    const timezone = await this.workspaceAccess.getTimezone(validWorkspaceId);

    await runInWorkspace(this.db, validWorkspaceId, async (tx) => {
      const row = await this.lockDebt(tx, validWorkspaceId, debtId);
      const rules = KIND_FIELDS[row.kind];
      for (const field of rules.never) {
        if (input[field] !== undefined) {
          throw invalid(field, 'This debt has no such field');
        }
      }
      for (const field of rules.required) {
        if (input[field] === null) {
          throw invalid(field, 'This debt needs this field');
        }
      }

      const { owed, ...changes } = input;
      // An archived card holds nothing owed, as its archive required. Its
      // wallet is held after the debt, as a payment holds it, so that no
      // archive reads the debt between this check and the write (ADR-067).
      if (row.walletId && owed !== undefined && owed > 0n) {
        const card = await this.walletService.findForWrite(
          row.workspaceId,
          [row.walletId],
          tx,
        );
        if (card.get(row.walletId)?.archived) {
          throw invalid('owed', WALLET_ARCHIVED);
        }
      }
      await tx
        .update(debts)
        .set({
          ...changes,
          // What is stated as owed now becomes the new starting figure.
          ...(owed !== undefined && {
            owedBase:
              owed +
              (await this.ledgerPart(tx, row.workspaceId, row, timezone)),
          }),
          updatedAt: new Date(),
        })
        .where(
          and(eq(debts.workspaceId, row.workspaceId), eq(debts.id, row.id)),
        );
    });
    return this.view(validWorkspaceId);
  }

  /** A soft delete: the wallet and every transaction stay. */
  async remove(
    workspaceId: string,
    userId: string,
    debtId: string,
  ): Promise<void> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    await this.requireOwner(validWorkspaceId, userId);
    await runInWorkspace(this.db, validWorkspaceId, async (tx) => {
      const row = await this.lockDebt(tx, validWorkspaceId, debtId);
      await tx
        .update(debts)
        .set({ deletedAt: new Date() })
        .where(
          and(eq(debts.workspaceId, row.workspaceId), eq(debts.id, row.id)),
        );
    });
  }

  /** Whether something is owed on a live card debt of the wallet. */
  async owesOn(
    tx: Tx,
    workspaceId: string,
    walletId: string,
  ): Promise<boolean> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const rows = await tx
      .select()
      .from(debts)
      .where(
        and(
          eq(debts.workspaceId, validWorkspaceId),
          eq(debts.walletId, idSchema.parse(walletId)),
          isNull(debts.deletedAt),
        ),
      );
    if (rows.length === 0) return false;
    const timezone = await this.workspaceAccess.getTimezone(validWorkspaceId);
    for (const row of rows) {
      if ((await this.owedOf(tx, row, timezone)) > 0n) return true;
    }
    return false;
  }

  /** Records one payment as one transaction, at most what is owed. */
  async pay(
    workspaceId: string,
    userId: string,
    debtId: string,
    input: DebtPaymentInput,
  ): Promise<DebtsView> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    await this.requireOwner(validWorkspaceId, userId);
    const timezone = await this.workspaceAccess.getTimezone(validWorkspaceId);

    await runInWorkspace(this.db, validWorkspaceId, async (tx) => {
      const row = await this.lockDebt(tx, validWorkspaceId, debtId);
      const named = await this.walletService.findForWrite(
        row.workspaceId,
        [input.walletId, ...(row.walletId ? [row.walletId] : [])],
        tx,
      );
      const wallet = named.get(input.walletId);
      if (!wallet) {
        throw invalid('walletId', 'Wallet does not exist in workspace');
      }
      if (wallet.archived) throw invalid('walletId', WALLET_ARCHIVED);
      // A payment of a card goes into its wallet, which may be archived once
      // nothing was owed on it. The refusal has a path of its own, since the
      // paying wallet is not at fault (ADR-067).
      if (row.walletId && named.get(row.walletId)?.archived) {
        throw new AppError(
          'CONFLICT',
          HttpStatus.CONFLICT,
          'The card wallet is archived',
          [{ path: ['card'], message: 'The card wallet is archived' }],
        );
      }
      // Paying a debt from a card only moves it.
      if (wallet.type === 'credit') {
        throw invalid('walletId', 'A credit card cannot pay a debt');
      }
      if (row.walletId && input.categoryId !== undefined) {
        throw invalid('categoryId', 'A card payment has no category');
      }
      if (!row.walletId && input.categoryId === undefined) {
        throw invalid('categoryId', 'A loan payment needs a category');
      }
      if (input.amount > (await this.owedOf(tx, row, timezone))) {
        throw invalid('amount', 'The payment is more than what is owed');
      }

      const transactionId = await this.transactionService.createDebtPayment(
        tx,
        row.workspaceId,
        {
          title: row.name,
          amount: input.amount,
          walletId: input.walletId,
          ...(row.walletId
            ? { toWalletId: row.walletId }
            : { categoryId: input.categoryId! }),
        },
      );
      // A card's payments are read from its wallet, so only a loan's are linked.
      if (!row.walletId) {
        await tx.insert(debtPayments).values({
          workspaceId: row.workspaceId,
          debtId: row.id,
          transactionId,
        });
      }
    });
    return this.view(validWorkspaceId);
  }

  async setPlan(
    workspaceId: string,
    userId: string,
    input: DebtPlanInput,
  ): Promise<DebtsView> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    await this.requireOwner(validWorkspaceId, userId);
    await runInWorkspace(this.db, validWorkspaceId, async (tx) => {
      await tx
        .insert(debtSettings)
        .values({ workspaceId: validWorkspaceId, ...input })
        .onConflictDoUpdate({
          target: debtSettings.workspaceId,
          set: { ...input, updatedAt: new Date() },
        });
    });
    return this.view(validWorkspaceId);
  }
}
