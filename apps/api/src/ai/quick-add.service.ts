import {
  baselineOf,
  compareWithBaseline,
  idSchema,
  isCorrectOnFirstTry,
  parseItemsWithRules,
  parseRecordItemsSchema,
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
import { and, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { CategoryService } from '../category/category.service.js';
import { AppError } from '../common/errors/app-error.js';
import { DB } from '../database/tokens.js';
import type { Db, Tx } from '../database/types.js';
import { runInWorkspace } from '../database/workspace-scope.js';
import { TransactionService } from '../transaction/transaction.service.js';
import { WalletService } from '../wallet/wallet.service.js';
import { WorkspaceAccessService } from '../workspace/workspace-access.service.js';
import { AiProviderService } from './ai-provider.service.js';
import { aiParses, aiProviders, correctionExamples } from './ai.schema.js';

/** A saved item with the parse item it came from, and what the user changed. */
interface ReviewedItem {
  saved: SaveQuickAddItem;
  source: ParseRecordItem;
  changes: ReturnType<typeof compareWithBaseline>;
}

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
    const [today, wallets, categories, merchantRules] = await Promise.all([
      this.today(timezone),
      // Oldest first, which makes the first one the default wallet.
      this.walletService.listWithBalances(validWorkspaceId),
      this.categoryService.listOrdered(validWorkspaceId),
      this.categoryService.listMerchantRules(validWorkspaceId),
    ]);
    const ruled = parseItemsWithRules(text, {
      today,
      wallets,
      categories,
      merchantRules,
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
          .select({ status: aiParses.status, result: aiParses.result })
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

    // An item without words for a rule to match creates no rule.
    const rules = reviewed.flatMap(({ saved, source, changes }) =>
      (changes.category || changes.wallet) && source.pattern !== null
        ? [
            {
              pattern: source.pattern,
              categoryId: saved.categoryId,
              walletId: changes.wallet ? saved.walletId : undefined,
              createdBy: userId,
            },
          ]
        : [],
    );
    // In pattern order, as `upsertMerchantRule` asks. The sort is stable, so of
    // two items with the same words, the later one still wins.
    rules.sort((a, b) =>
      a.pattern < b.pattern ? -1 : a.pattern > b.pattern ? 1 : 0,
    );
    for (const rule of rules) {
      await this.categoryService.upsertMerchantRule(tx, workspaceId, rule);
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
        .set({ status: 'undone' })
        .where(
          and(
            eq(aiParses.workspaceId, validWorkspaceId),
            eq(aiParses.id, parse.id),
          ),
        );
    });
  }
}
