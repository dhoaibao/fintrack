import { randomUUID } from 'node:crypto';
import {
  idSchema,
  MAX_AI_PROVIDERS,
  type AiCallOutcome,
  type AiProvider,
  type AiProviderTest,
  type CreateAiProviderInput,
  type UpdateAiProviderInput,
} from '@fintrack/shared';
import {
  HttpStatus,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, eq, gt, sql } from 'drizzle-orm';
import { z } from 'zod';
import { CategoryService } from '../category/category.service.js';
import { AppError } from '../common/errors/app-error.js';
import type { AiEnv } from '../config/env.js';
import { DB } from '../database/tokens.js';
import type { Db, Tx } from '../database/types.js';
import { runInWorkspace } from '../database/workspace-scope.js';
import { WalletService } from '../wallet/wallet.service.js';
import { WorkspaceAccessService } from '../workspace/workspace-access.service.js';
import { aiProviders } from './ai.schema.js';
import { checkBaseUrl } from './base-url.js';
import { callProvider, type ProviderSettings } from './llm-adapter.js';
import {
  decryptProviderKey,
  encryptProviderKey,
  KEY_VERSION,
} from './provider-key.js';

export const AI_ENV = Symbol('AI_ENV');

/** What a connection test asks every provider to read. */
const TEST_SENTENCE = 'cf 35k momo';

/** A test that ends before anything is sent. */
function unsent(outcome: AiCallOutcome): AiProviderTest {
  return { outcome, httpStatus: null, latencyMs: 0, result: null };
}

/** What is read of a profile. The encrypted key is not part of it. */
const profileColumns = {
  id: aiProviders.id,
  protocol: aiProviders.protocol,
  name: aiProviders.name,
  baseUrl: aiProviders.baseUrl,
  model: aiProviders.model,
  keyLast4: aiProviders.keyLast4,
  temperature: aiProviders.temperature,
  timeoutMs: aiProviders.timeoutMs,
  priority: aiProviders.priority,
  enabled: aiProviders.enabled,
  lastOutcome: aiProviders.lastOutcome,
  lastHttpStatus: aiProviders.lastHttpStatus,
  lastLatencyMs: aiProviders.lastLatencyMs,
};

type ProfileRow = {
  [
    Column in keyof typeof profileColumns
  ]: (typeof aiProviders.$inferSelect)[Column];
};

function toProvider({
  lastOutcome,
  lastHttpStatus,
  lastLatencyMs,
  ...profile
}: ProfileRow): AiProvider {
  return {
    ...profile,
    lastCall:
      lastOutcome === null || lastLatencyMs === null
        ? null
        : {
            outcome: lastOutcome,
            httpStatus: lastHttpStatus,
            latencyMs: lastLatencyMs,
          },
  };
}

// No error here quotes the input: it can hold a key.
function invalidField(field: string, message: string): AppError {
  return new AppError(
    'VALIDATION_FAILED',
    HttpStatus.BAD_REQUEST,
    'Request validation failed',
    [{ path: [field], message }],
  );
}

function ofProfile(workspaceId: string, providerId: string) {
  return and(
    eq(aiProviders.workspaceId, workspaceId),
    eq(aiProviders.id, providerId),
  );
}

/**
 * One at a time for each workspace, until the transaction ends: whatever adds,
 * removes, or moves a profile. So the places stay 1 to the number of profiles,
 * and creates that come together cannot pass the limit.
 */
async function lockChain(tx: Tx, workspaceId: string) {
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtextextended(${`ai_providers:${workspaceId}`}, 0))`,
  );
}

async function listIn(
  reader: Db | Tx,
  workspaceId: string,
): Promise<AiProvider[]> {
  const rows = await reader
    .select(profileColumns)
    .from(aiProviders)
    .where(eq(aiProviders.workspaceId, workspaceId))
    .orderBy(asc(aiProviders.priority));
  return rows.map(toProvider);
}

// An id in a path can be written in capitals. The lock and the stored key need
// one form of it.
function toWorkspaceId(value: string): string {
  return idSchema.parse(value).toLowerCase();
}

function toProviderId(value: string): string {
  const parsed = idSchema.safeParse(value);
  if (!parsed.success) throw new NotFoundException();
  return parsed.data.toLowerCase();
}

@Injectable()
export class AiProviderService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(AI_ENV) private readonly env: AiEnv,
    private readonly walletService: WalletService,
    private readonly categoryService: CategoryService,
    private readonly workspaceAccess: WorkspaceAccessService,
  ) {}

  /** In the order of the fallback chain. */
  list(workspaceId: string): Promise<AiProvider[]> {
    return listIn(this.db, toWorkspaceId(workspaceId));
  }

  /** Adds a profile at the end of the chain. */
  async create(
    workspaceId: string,
    userId: string,
    input: CreateAiProviderInput,
  ): Promise<AiProvider> {
    const validWorkspaceId = toWorkspaceId(workspaceId);
    const baseUrl = this.acceptedBaseUrl(input.baseUrl);
    const masterKey = this.masterKey();
    // Chosen here, because the stored key is bound to it.
    const id = randomUUID();
    const { apiKey, ...settings } = input;

    return runInWorkspace(this.db, validWorkspaceId, async (tx) => {
      await lockChain(tx, validWorkspaceId);
      const existing = await listIn(tx, validWorkspaceId);
      if (existing.length >= MAX_AI_PROVIDERS) {
        throw new AppError(
          'CONFLICT',
          HttpStatus.CONFLICT,
          `A workspace has at most ${MAX_AI_PROVIDERS} AI providers`,
        );
      }
      const [created] = await tx
        .insert(aiProviders)
        .values({
          ...settings,
          baseUrl,
          id,
          workspaceId: validWorkspaceId,
          createdBy: userId,
          apiKeyEnc: encryptProviderKey(masterKey, apiKey, {
            workspaceId: validWorkspaceId,
            providerId: id,
            protocol: input.protocol,
            baseUrl,
          }),
          keyLast4: apiKey.slice(-4),
          keyVersion: KEY_VERSION,
          priority: existing.length + 1,
        })
        .returning(profileColumns);
      return toProvider(created!);
    });
  }

  /**
   * Replaces the settings of a profile. Without a key, the stored one stays,
   * which needs the same protocol and address.
   */
  async update(
    workspaceId: string,
    providerId: string,
    input: UpdateAiProviderInput,
  ): Promise<AiProvider> {
    const validWorkspaceId = toWorkspaceId(workspaceId);
    const id = toProviderId(providerId);
    const { apiKey, ...settings } = input;

    return runInWorkspace(this.db, validWorkspaceId, async (tx) => {
      // Locked, so that no other change can alter what the stored key is bound
      // to between this read and the write.
      const [stored] = await tx
        .select(profileColumns)
        .from(aiProviders)
        .where(ofProfile(validWorkspaceId, id))
        .for('update');
      if (!stored) throw new NotFoundException();

      const baseUrl = this.acceptedBaseUrl(input.baseUrl);
      const moved =
        baseUrl !== stored.baseUrl || input.protocol !== stored.protocol;
      if (moved && apiKey === undefined) {
        throw invalidField(
          'apiKey',
          'Enter the key again to change the protocol or the base URL',
        );
      }
      const replacement =
        apiKey === undefined
          ? {}
          : {
              apiKeyEnc: encryptProviderKey(this.masterKey(), apiKey, {
                workspaceId: validWorkspaceId,
                providerId: id,
                protocol: input.protocol,
                baseUrl,
              }),
              keyLast4: apiKey.slice(-4),
              keyVersion: KEY_VERSION,
              // What the old key's calls said says nothing about this one.
              lastOutcome: null,
              lastHttpStatus: null,
              lastLatencyMs: null,
            };
      const [updated] = await tx
        .update(aiProviders)
        .set({ ...settings, baseUrl, ...replacement })
        .where(ofProfile(validWorkspaceId, id))
        .returning(profileColumns);
      return toProvider(updated!);
    });
  }

  /** Removes a profile with its key, and closes the gap in the chain. */
  async delete(workspaceId: string, providerId: string): Promise<void> {
    const validWorkspaceId = toWorkspaceId(workspaceId);
    const id = toProviderId(providerId);

    await runInWorkspace(this.db, validWorkspaceId, async (tx) => {
      await lockChain(tx, validWorkspaceId);
      const [removed] = await tx
        .delete(aiProviders)
        .where(ofProfile(validWorkspaceId, id))
        .returning({ priority: aiProviders.priority });
      if (!removed) throw new NotFoundException();
      await tx
        .update(aiProviders)
        .set({ priority: sql`${aiProviders.priority} - 1` })
        .where(
          and(
            eq(aiProviders.workspaceId, validWorkspaceId),
            gt(aiProviders.priority, removed.priority),
          ),
        );
    });
  }

  /** `ids` must be every profile of the workspace, in lowercase, each once. */
  async reorder(
    workspaceId: string,
    ids: readonly string[],
  ): Promise<AiProvider[]> {
    const validWorkspaceId = toWorkspaceId(workspaceId);

    return runInWorkspace(this.db, validWorkspaceId, async (tx) => {
      await lockChain(tx, validWorkspaceId);
      const stored = new Set(
        (await listIn(tx, validWorkspaceId)).map(({ id }) => id),
      );
      if (ids.length !== stored.size || !ids.every((id) => stored.has(id))) {
        throw invalidField(
          'ids',
          'Must name every provider of the workspace once',
        );
      }
      for (const [position, id] of ids.entries()) {
        await tx
          .update(aiProviders)
          .set({ priority: position + 1 })
          .where(ofProfile(validWorkspaceId, id));
      }
      return listIn(tx, validWorkspaceId);
    });
  }

  /** Tests settings that are not saved, and stores nothing. */
  async testDraft(
    workspaceId: string,
    input: CreateAiProviderInput,
  ): Promise<AiProviderTest> {
    const validWorkspaceId = toWorkspaceId(workspaceId);
    const baseUrl = this.acceptedBaseUrl(input.baseUrl);
    // Without it a profile can be neither added nor tested.
    this.masterKey();
    return this.testWithSample(
      validWorkspaceId,
      { ...input, baseUrl },
      input.apiKey,
    );
  }

  /** Tests a profile with its stored key, and keeps how the call ended. */
  async testSaved(
    workspaceId: string,
    providerId: string,
  ): Promise<AiProviderTest> {
    const validWorkspaceId = toWorkspaceId(workspaceId);
    const id = toProviderId(providerId);
    const [stored] = await this.db
      .select({
        protocol: aiProviders.protocol,
        baseUrl: aiProviders.baseUrl,
        model: aiProviders.model,
        temperature: aiProviders.temperature,
        timeoutMs: aiProviders.timeoutMs,
        apiKeyEnc: aiProviders.apiKeyEnc,
        keyVersion: aiProviders.keyVersion,
      })
      .from(aiProviders)
      .where(ofProfile(validWorkspaceId, id));
    if (!stored) throw new NotFoundException();

    const apiKey = decryptProviderKey(this.masterKey(), stored.apiKeyEnc, {
      keyVersion: stored.keyVersion,
      workspaceId: validWorkspaceId,
      providerId: id,
      protocol: stored.protocol,
      baseUrl: stored.baseUrl,
    });
    let test: AiProviderTest;
    if (apiKey === null) {
      test = unsent('key_unreadable');
    } else if (
      // The operator's list, or the rules, may have changed since it was saved.
      checkBaseUrl(stored.baseUrl, this.env.allowedOrigins) !== stored.baseUrl
    ) {
      test = unsent('refused_address');
    } else {
      test = await this.testWithSample(validWorkspaceId, stored, apiKey);
    }

    await runInWorkspace(this.db, validWorkspaceId, (tx) =>
      tx
        .update(aiProviders)
        .set({
          lastOutcome: test.outcome,
          lastHttpStatus: test.httpStatus,
          lastLatencyMs: test.latencyMs,
        })
        // Not when the key was replaced or the profile removed meanwhile:
        // what was tested is then gone.
        .where(
          and(
            ofProfile(validWorkspaceId, id),
            eq(aiProviders.apiKeyEnc, stored.apiKeyEnc),
          ),
        ),
    );
    return test;
  }

  /**
   * Asks the provider to read the sample, with the lists that a parse of this
   * workspace would send, and no examples.
   */
  private async testWithSample(
    workspaceId: string,
    { protocol, baseUrl, model, temperature, timeoutMs }: ProviderSettings,
    apiKey: string,
  ): Promise<AiProviderTest> {
    const timezone = await this.workspaceAccess.getTimezone(workspaceId);
    const [today, wallets, categories] = await Promise.all([
      this.today(timezone),
      this.walletService.listWithBalances(workspaceId),
      this.categoryService.listOrdered(workspaceId),
    ]);
    const answer = await callProvider(
      { protocol, baseUrl, model, temperature, timeoutMs },
      apiKey,
      { items: [TEST_SENTENCE], wallets, categories, today },
      { allowedOrigins: this.env.allowedOrigins },
    );
    return {
      outcome: answer.outcome,
      httpStatus: answer.httpStatus,
      latencyMs: answer.latencyMs,
      result: answer.outcome === 'success' ? answer.items[0]! : null,
    };
  }

  private async today(timezone: string): Promise<string> {
    const result = await this.db.execute(
      sql`select to_char(now() at time zone ${timezone}, 'YYYY-MM-DD') as today`,
    );
    return z.object({ today: z.string() }).parse(result.rows[0]).today;
  }

  private acceptedBaseUrl(input: string): string {
    const baseUrl = checkBaseUrl(input, this.env.allowedOrigins);
    if (baseUrl === null) {
      throw invalidField(
        'baseUrl',
        'Must be an https URL with a host name, without user info, query, or fragment',
      );
    }
    return baseUrl;
  }

  /** Without it, no key is stored (ADR-016). */
  private masterKey(): Buffer {
    if (this.env.masterKey === null) {
      throw new AppError(
        'AI_KEYS_UNAVAILABLE',
        HttpStatus.CONFLICT,
        'This server cannot store provider keys',
      );
    }
    return this.env.masterKey;
  }
}
