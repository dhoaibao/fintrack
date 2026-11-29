import { z } from 'zod';
import { idSchema } from './common.js';
import { parsedTxSchema } from './parsed-tx.js';

/** The API protocols that FinTrack speaks (ADR-003). */
export const aiProtocolSchema = z.enum(['openai', 'anthropic', 'gemini']);

export const MAX_AI_PROVIDERS = 5;

// No message here may quote the input: a field can hold a key.
const nameSchema = z
  .string()
  .trim()
  .min(1)
  .max(60)
  // PostgreSQL stores neither a NUL nor half of a surrogate pair.
  .refine(
    (name) => !/[\p{Cc}\p{Cs}]/u.test(name),
    'has a character that is not allowed',
  );

// Printable ASCII without spaces, as a URL and an HTTP header can hold it.
const modelSchema = z
  .string()
  .trim()
  .regex(/^[!-~]{1,200}$/, 'must be 1 to 200 ASCII characters without spaces');

const API_KEY = /^[!-~]{12,512}$/;
const API_KEY_MESSAGE = 'must be 12 to 512 ASCII characters without spaces';

const apiKeySchema = z.string().trim().regex(API_KEY, API_KEY_MESSAGE);

/** A blank key means that the stored one stays. */
const replacementKeySchema = z
  .string()
  .trim()
  .refine((key) => key === '' || API_KEY.test(key), API_KEY_MESSAGE)
  .transform((key) => (key === '' ? undefined : key))
  .optional();

const settings = {
  protocol: aiProtocolSchema,
  name: nameSchema,
  // The API applies the `base_url` rules, which need its allowed origins.
  baseUrl: z.string().trim().min(1).max(500),
  model: modelSchema,
};

const temperatureSchema = z.number().min(0).max(1);
const timeoutMsSchema = z.number().int().min(1000).max(30_000);

export const createAiProviderInputSchema = z.strictObject({
  ...settings,
  apiKey: apiKeySchema,
  temperature: temperatureSchema.default(0.2),
  timeoutMs: timeoutMsSchema.default(15_000),
  enabled: z.boolean().default(true),
});

/**
 * Every field but the key is required: a default would turn a disabled profile
 * on again when a change leaves `enabled` out.
 */
export const updateAiProviderInputSchema = z.strictObject({
  ...settings,
  apiKey: replacementKeySchema,
  temperature: temperatureSchema,
  timeoutMs: timeoutMsSchema,
  enabled: z.boolean(),
});

/** Every profile of the workspace, in the new order of the chain. */
export const reorderAiProvidersInputSchema = z.strictObject({
  ids: z
    // Lowercase, as the database returns them, so that ids compare as text.
    .array(idSchema.overwrite((id) => id.toLowerCase()))
    .max(MAX_AI_PROVIDERS)
    .refine((ids) => new Set(ids).size === ids.length, 'must not repeat an id'),
});

/**
 * How a call to a provider ended. `network_error` is a name that did not
 * resolve, or a connection or TLS failure; `key_unreadable` is a stored key
 * that this server's master key cannot read, so nothing was sent.
 */
export const aiCallOutcomeSchema = z.enum([
  'success',
  'http_error',
  'timeout',
  'refused_address',
  'schema_mismatch',
  'network_error',
  'key_unreadable',
]);

/** All that is told about a call: nothing that the provider wrote. */
const callSummary = {
  outcome: aiCallOutcomeSchema,
  /** Null when no answer came back. */
  httpStatus: z.number().int().nullable(),
  latencyMs: z.number().int().min(0),
};

export const aiLastCallSchema = z.object(callSummary);

/** What a connection test answers. */
export const aiProviderTestSchema = z.object({
  ...callSummary,
  /** The item read from the sample, only with the outcome `success`. */
  result: parsedTxSchema.nullable(),
});

/** A profile as the API returns it. It never holds the key. */
export const aiProviderSchema = z.object({
  id: idSchema,
  protocol: aiProtocolSchema,
  name: z.string(),
  baseUrl: z.string(),
  model: z.string(),
  keyLast4: z.string().length(4),
  temperature: z.number(),
  timeoutMs: z.number().int(),
  /** The place in the chain, from 1. */
  priority: z.number().int().min(1),
  enabled: z.boolean(),
  /** The last call with these settings' key, if there was one. */
  lastCall: aiLastCallSchema.nullable(),
});

export const aiProvidersSchema = z.object({
  providers: z.array(aiProviderSchema),
});

export type AiProtocol = z.output<typeof aiProtocolSchema>;
export type AiCallOutcome = z.output<typeof aiCallOutcomeSchema>;
export type AiLastCall = z.output<typeof aiLastCallSchema>;
export type AiProviderTest = z.output<typeof aiProviderTestSchema>;
export type AiProvider = z.output<typeof aiProviderSchema>;
export type CreateAiProviderInput = z.output<
  typeof createAiProviderInputSchema
>;
export type UpdateAiProviderInput = z.output<
  typeof updateAiProviderInputSchema
>;
export type ReorderAiProvidersInput = z.output<
  typeof reorderAiProvidersInputSchema
>;
