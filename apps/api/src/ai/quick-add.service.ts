import {
  baselineOf,
  compareWithBaseline,
  idSchema,
  isCorrectOnFirstTry,
  parseItemsWithRules,
  parseRecordItemsSchema,
  pendingRecordSchema,
  savedItemSchema,
  saveQuickAddInputSchema,
  type ParseRecordItem,
  type QuickAddFigures,
  type QuickAddParse,
  type SavedItem,
  type SaveQuickAddInput,
  type SaveQuickAddItem,
  type Transaction,
} from '@fintrack/shared';
import {
  HttpStatus,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, desc, eq, isNotNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { CategoryService } from '../category/category.service.js';
import { AppError } from '../common/errors/app-error.js';
import { DB } from '../database/tokens.js';
import type { Db, Tx } from '../database/types.js';
import { runInWorkspace } from '../database/workspace-scope.js';
import { TransactionService } from '../transaction/transaction.service.js';
import { WALLET_ARCHIVED, WalletService } from '../wallet/wallet.service.js';
import { WorkspaceAccessService } from '../workspace/workspace-access.service.js';
import { AiProviderService } from './ai-provider.service.js';
import { aiParses, aiProviders, correctionExamples } from './ai.schema.js';
import { UserDirectoryService } from '../auth/user-directory.service.js';

/** A saved item with the parse item it came from, and what the user changed. */
interface ReviewedItem {
  saved: SaveQuickAddItem;
  source: ParseRecordItem;
  changes: ReturnType<typeof compareWithBaseline>;
  /**
   * Whether the saved title is not the one the parse gave. It is no correction,
   * so `changes` leaves it out; only a rule's title learns from it.
   */
  titleChanged: boolean;
}

/** What learning writes to a merchant rule. */
type RuleWrite =
  | {
      titleOnly: false;
      pattern: string;
      categoryId: string;
      walletId?: string;
      title: string | null;
      createdBy: string;
    }
  | { titleOnly: true; pattern: string; title: string | null };

/** Without the fields that only say which parse item and option it is. */
function toSavedItem(item: SaveQuickAddItem): SavedItem {
  return {
    kind: item.kind,
    amount: item.amount,
    title: item.title,
    categoryId: item.categoryId,
    walletId: item.walletId,
    occurredAt: item.occurredAt,
    split: item.split,
  };
}

function invalidItem(
  position: number,
  field: 'index' | 'option',
  message: string,
): AppError {
  return new AppError(
    'VALIDATION_FAILED',
    HttpStatus.BAD_REQUEST,
    'Request validation failed',
    [{ path: ['items', position, field], message }],
  );
}

function review(
  items: readonly ParseRecordItem[],
  saved: readonly SaveQuickAddItem[],
): ReviewedItem[] {
  return saved.map((item, position) => {
    const source = items[item.index];
    if (!source) {
      throw invalidItem(position, 'index', 'The parse has no such item');
    }
    const baseline = baselineOf(source.parsed, item.option);
    if (!baseline) {
      throw invalidItem(
        position,
        'option',
        'Must name an option of the question, or be null without a question',
      );
    }
    return {
      saved: item,
      source,
      changes: compareWithBaseline(item, baseline),
      titleChanged: item.title !== baseline.merchant,
    };
  });
}

@Injectable()
export class QuickAddService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly walletService: WalletService,
    private readonly categoryService: CategoryService,
    private readonly transactionService: TransactionService,
    private readonly workspaceAccess: WorkspaceAccessService,
    private readonly aiProviderService: AiProviderService,
    private readonly users: UserDirectoryService,
  ) {}

  private async today(timezone: string): Promise<string> {
    const result = await this.db.execute(
      sql`select to_char(now() at time zone ${timezone}, 'YYYY-MM-DD') as today`,
    );
    return z.object({ today: z.string() }).parse(result.rows[0]).today;
  }

  async parse(
    workspaceId: string,
    userId: string,
    text: string,
  ): Promise<QuickAddParse> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const startedAt = performance.now();
    const timezone = await this.workspaceAccess.getTimezone(validWorkspaceId);
    const [today, wallets, categories, merchantRules, language] =
      await Promise.all([
        this.today(timezone),
        // In the order of the workspace, whose first is the default (ADR-065).
        // An archived wallet is not offered, so no learned rule fills it.
        this.walletService.listActive(validWorkspaceId),
        this.categoryService.listOrdered(validWorkspaceId),
        this.categoryService.listMerchantRules(validWorkspaceId),
        // What quick add asks is in the user's language (ADR-091).
        this.users.languageOf(userId),
      ]);
    const ruled = parseItemsWithRules(text, {
      today,
      wallets,
      categories,
      merchantRules,
      language,
    });
    // Only these may leave the server (section 3 of the spec). The rule engine
    // gives an item a confidence of 1 exactly when it is certain of it.
    const unsure = ruled.filter(({ parsed }) => parsed.confidence < 1);
    const chain =
      unsure.length === 0
        ? { success: null, firstFailed: null, tried: [] }
        : await this.aiProviderService.parseWithChain(validWorkspaceId, {
            items: unsure.map((item) => item.text),
            wallets,
            categories,
            today,
            language,
          });
    const read = new Map(
      chain.success?.items.map((parsed, i) => [unsure[i]!, parsed]),
    );
    // The text and the pattern stay the rule engine's: learning goes by them.
    const items = ruled.map((item) => {
      const parsed = read.get(item) ?? item.parsed;
      // A wallet that the provider left empty is the rule engine's: the one
      // the item names, or else the usual one (ADR-026).
      const walletId = parsed.walletId ?? item.parsed.walletId;
      return { ...item, parsed: { ...parsed, walletId } };
    });
    const provider = chain.success && {
      id: chain.success.profile.id,
      name: chain.success.profile.name,
    };
    // Field by field: a profile here also holds its encrypted key.
    const attempts = chain.tried.map(({ profile, outcome, httpStatus }) => ({
      id: profile.id,
      name: profile.name,
      outcome,
      httpStatus,
    }));
    const latencyMs = Math.round(performance.now() - startedAt);

    const id = await runInWorkspace(this.db, validWorkspaceId, async (tx) => {
      const [inserted] = await tx
        .insert(aiParses)
        .values({
          workspaceId: validWorkspaceId,
          createdBy: userId,
          inputText: text,
          latencyMs,
          providerId:
            provider &&
            (await this.lockProfile(tx, validWorkspaceId, provider.id)),
          firstProviderFailed: chain.firstFailed,
          result: z.encode(parseRecordItemsSchema, items),
        })
        .returning({ id: aiParses.id });
      return inserted!.id;
    });

    return { id, items, provider, attempts };
  }

  /** The parses of the calendar month of `now` in the workspace timezone. */
  async figures(
    workspaceId: string,
    now: Date = new Date(),
  ): Promise<QuickAddFigures> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const timezone = await this.workspaceAccess.getTimezone(validWorkspaceId);
    // The first midnight of the month, as the clocks of the workspace show it.
    const month = sql`date_trunc('month', ${now.toISOString()}::timestamptz at time zone ${timezone})`;
    const [row] = await this.db
      .select({
        month: sql<string>`to_char(${month}, 'YYYY-MM')`,
        parses: sql<number>`count(*)::int`,
        // Null exactly while a parse has never been saved.
        saved: sql<number>`count(${aiParses.correctFirstTry})::int`,
        correctFirstTry: sql<number>`count(*) filter (where ${aiParses.correctFirstTry})::int`,
        averageLatencyMs: sql<
          number | null
        >`round(avg(${aiParses.latencyMs}))::int`,
        firstProviderFailed: sql<number>`count(*) filter (where ${aiParses.firstProviderFailed})::int`,
      })
      .from(aiParses)
      .where(
        and(
          eq(aiParses.workspaceId, validWorkspaceId),
          sql`${aiParses.createdAt} >= ${month} at time zone ${timezone}`,
          sql`${aiParses.createdAt} < (${month} + interval '1 month') at time zone ${timezone}`,
        ),
      );
    return row!;
  }

  /**
   * The id of the profile if it is still there, or null. It cannot be deleted
   * before the transaction ends, so a record may point to it.
   */
  private async lockProfile(
    tx: Tx,
    workspaceId: string,
    providerId: string,
  ): Promise<string | null> {
    const [row] = await tx
      .select({ id: aiProviders.id })
      .from(aiProviders)
      .where(
        and(
          eq(aiProviders.workspaceId, workspaceId),
          eq(aiProviders.id, providerId),
        ),
      )
      .for('key share');
    return row?.id ?? null;
  }

  /**
   * Reads a parse of the workspace and locks it until the transaction ends, so
   * that of two requests for one parse, the second sees what the first did.
   */
  private async lockParse(tx: Tx, workspaceId: string, parseId: string) {
    const validParseId = idSchema.safeParse(parseId);
    const [row] = validParseId.success
      ? await tx
          .select({
            status: aiParses.status,
            result: aiParses.result,
            pending: aiParses.pending,
          })
          .from(aiParses)
          .where(
            and(
              eq(aiParses.workspaceId, workspaceId),
              eq(aiParses.id, validParseId.data),
            ),
          )
          .for('update')
      : [];
    if (!row) {
      throw new NotFoundException();
    }
    return { ...row, id: validParseId.data as string };
  }

  /** Creates every submitted item, or nothing. A parse is saved only once. */
  async save(
    workspaceId: string,
    userId: string,
    parseId: string,
    input: SaveQuickAddInput,
  ): Promise<Transaction[]> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const timezone = await this.workspaceAccess.getTimezone(validWorkspaceId);

    return runInWorkspace(this.db, validWorkspaceId, async (tx) => {
      const parse = await this.lockParse(tx, validWorkspaceId, parseId);
      if (parse.status !== 'parsed') {
        throw new AppError(
          'CONFLICT',
          HttpStatus.CONFLICT,
          'This parse was already saved',
        );
      }
      const items = parseRecordItemsSchema.parse(parse.result);
      const reviewed = review(items, input.items);
      for (const [position, item] of (input.pending ?? []).entries()) {
        const source = items[item.index];
        const fail = (field: string, message: string): never => {
          throw new AppError(
            'VALIDATION_FAILED',
            HttpStatus.BAD_REQUEST,
            'Request validation failed',
            [{ path: ['pending', position, field], message }],
          );
        };
        if (!source) fail('index', 'The parse has no such item');
        if (item.option !== null && !baselineOf(source!.parsed, item.option))
          fail('option', 'Invalid option');
        if (item.walletId) {
          const named = (
            await this.walletService.findForWrite(
              validWorkspaceId,
              [item.walletId],
              tx,
            )
          ).get(item.walletId);
          if (!named) fail('walletId', 'Wallet does not exist in workspace');
          else if (named.archived) fail('walletId', WALLET_ARCHIVED);
        }
        if (item.categoryId) {
          const category = await this.categoryService.findInWorkspace(
            validWorkspaceId,
            item.categoryId,
            tx,
          );
          if (!category || category.kind !== item.kind)
            fail('categoryId', 'Category does not match workspace and kind');
        }
      }

      const created = await this.transactionService.createFromQuickAdd(
        tx,
        validWorkspaceId,
        { id: parse.id, timezone },
        input.items,
      );
      await tx
        .update(aiParses)
        .set({
          status: 'saved',
          pending: input.pending?.length
            ? z.encode(pendingRecordSchema, {
                learn: input.learn,
                items: input.pending,
              })
            : null,
          savedItems: z.encode(
            saveQuickAddInputSchema.shape.items,
            input.items,
          ),
          correctFirstTry: isCorrectOnFirstTry(
            items.map((item) => item.parsed),
            input.items,
          ),
        })
        .where(
          and(
            eq(aiParses.workspaceId, validWorkspaceId),
            eq(aiParses.id, parse.id),
          ),
        );
      if (input.learn) {
        await this.learn(tx, validWorkspaceId, userId, parse.id, reviewed);
      }
      return created;
    });
  }

  async listPending(workspaceId: string) {
    const id = idSchema.parse(workspaceId);
    const rows = await this.db
      .select({
        id: aiParses.id,
        result: aiParses.result,
        pending: aiParses.pending,
        createdAt: aiParses.createdAt,
      })
      .from(aiParses)
      .where(and(eq(aiParses.workspaceId, id), isNotNull(aiParses.pending)))
      .orderBy(desc(aiParses.createdAt));
    return rows.flatMap((row) => {
      const sources = parseRecordItemsSchema.parse(row.result);
      return pendingRecordSchema.parse(row.pending).items.map((item) => ({
        ...item,
        parseId: row.id,
        text: sources[item.index]!.text,
        parsed: sources[item.index]!.parsed,
        createdAt: row.createdAt.toISOString(),
      }));
    });
  }

  async resolvePending(
    workspaceId: string,
    userId: string,
    parseId: string,
    index: number,
    input?: Omit<SaveQuickAddItem, 'index'>,
  ) {
    const id = idSchema.parse(workspaceId);
    const timezone = input ? await this.workspaceAccess.getTimezone(id) : '';
    return runInWorkspace(this.db, id, async (tx) => {
      const parse = await this.lockParse(tx, id, parseId);
      if (parse.status !== 'saved' || !parse.pending)
        throw new NotFoundException();
      const pending = pendingRecordSchema.parse(parse.pending);
      if (!pending.items.some((item) => item.index === index))
        throw new NotFoundException();
      let transactions: Transaction[] = [];
      if (input) {
        const item = { ...input, index };
        const sources = parseRecordItemsSchema.parse(parse.result);
        const source = sources[index];
        const baseline = source && baselineOf(source.parsed, item.option);
        if (!baseline) {
          throw new AppError(
            'VALIDATION_FAILED',
            HttpStatus.BAD_REQUEST,
            'Request validation failed',
            [{ path: ['option'], message: 'Invalid option' }],
          );
        }
        const reviewed: ReviewedItem[] = [
          {
            saved: item,
            source: source!,
            changes: compareWithBaseline(item, baseline),
            titleChanged: item.title !== baseline.merchant,
          },
        ];
        transactions = await this.transactionService.createFromQuickAdd(
          tx,
          id,
          { id: parse.id, timezone },
          [item],
          true,
        );
        if (pending.learn) await this.learn(tx, id, userId, parse.id, reviewed);
      }
      const remaining = pending.items.filter((item) => item.index !== index);
      await tx
        .update(aiParses)
        .set({
          pending: remaining.length
            ? z.encode(pendingRecordSchema, { ...pending, items: remaining })
            : null,
        })
        .where(and(eq(aiParses.workspaceId, id), eq(aiParses.id, parse.id)));
      return transactions;
    });
  }

  private async learn(
    tx: Tx,
    workspaceId: string,
    userId: string,
    parseId: string,
    reviewed: readonly ReviewedItem[],
  ): Promise<void> {
    const examples = reviewed
      .filter(({ changes }) => changes.corrected)
      .map(({ saved, source }) => ({
        workspaceId,
        createdBy: userId,
        aiParseId: parseId,
        itemText: source.text,
        corrected: z.encode(savedItemSchema, toSavedItem(saved)),
      }));
    if (examples.length > 0) {
      await tx.insert(correctionExamples).values(examples);
    }

    // An item without words for a rule to match creates no rule. A rule is
    // written when the category or wallet changed, and keeps the saved title; a
    // change of the title alone only sets the title of a rule that exists
    // (ADR-085), as an unreviewed category must not become certain.
    const writes = reviewed.flatMap(
      ({ saved, source, changes, titleChanged }): RuleWrite[] => {
        if (source.pattern === null) return [];
        if (changes.category || changes.wallet) {
          return [
            {
              pattern: source.pattern,
              categoryId: saved.categoryId,
              walletId: changes.wallet ? saved.walletId : undefined,
              title: saved.title,
              createdBy: userId,
              titleOnly: false,
            },
          ];
        }
        return titleChanged
          ? [
              {
                pattern: source.pattern,
                title: saved.title,
                titleOnly: true,
              },
            ]
          : [];
      },
    );
    // In pattern order, as `upsertMerchantRule` asks, for both kinds of write.
    // The sort is stable, so of two items with the same words, the later one
    // still wins.
    writes.sort((a, b) =>
      a.pattern < b.pattern ? -1 : a.pattern > b.pattern ? 1 : 0,
    );
    for (const write of writes) {
      if (write.titleOnly) {
        await this.categoryService.setMerchantRuleTitle(
          tx,
          workspaceId,
          write.pattern,
          write.title,
        );
      } else {
        await this.categoryService.upsertMerchantRule(tx, workspaceId, write);
      }
    }
  }

  /**
   * Removes every transaction that the parse created. The parse stays saved, and
   * what was learned from it stays too. Undoing a parse that was not saved, or
   * undoing again, changes nothing.
   */
  async undo(workspaceId: string, parseId: string): Promise<void> {
    const validWorkspaceId = idSchema.parse(workspaceId);

    await runInWorkspace(this.db, validWorkspaceId, async (tx) => {
      const parse = await this.lockParse(tx, validWorkspaceId, parseId);
      if (parse.status !== 'saved') return;

      await this.transactionService.removeQuickAdd(
        tx,
        validWorkspaceId,
        parse.id,
      );
      await tx
        .update(aiParses)
        .set({ status: 'undone', pending: null })
        .where(
          and(
            eq(aiParses.workspaceId, validWorkspaceId),
            eq(aiParses.id, parse.id),
          ),
        );
    });
  }
}
