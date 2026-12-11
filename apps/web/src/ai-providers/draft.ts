/** The values of the S07 form, and what has to hold before they are sent. */
import {
  createAiProviderInputSchema,
  updateAiProviderInputSchema,
  type AiProtocol,
  type AiProvider,
  type CreateAiProviderInput,
  type Language,
  type UpdateAiProviderInput,
} from '@fintrack/shared';
import {
  FIELD_COPY,
  NOTES,
  protocolInfo,
  PROTOCOLS,
  type FieldName,
} from './copy.js';

export interface FormValues {
  protocol: AiProtocol;
  name: string;
  baseUrl: string;
  /** Blank on edit keeps the stored key. It is kept nowhere but here. */
  apiKey: string;
  model: string;
  temperature: number;
  timeoutMs: number;
  enabled: boolean;
}

export type FieldErrors = Partial<Record<FieldName, string>>;

export function initialValues(stored: AiProvider | null): FormValues {
  if (stored) {
    const { protocol, name, baseUrl, model, temperature, timeoutMs, enabled } =
      stored;
    return {
      protocol,
      name,
      baseUrl,
      apiKey: '',
      model,
      temperature,
      timeoutMs,
      enabled,
    };
  }
  return {
    protocol: 'openai',
    name: '',
    baseUrl: protocolInfo('openai').baseUrl,
    apiKey: '',
    model: '',
    temperature: 0.2,
    timeoutMs: 15_000,
    enabled: true,
  };
}

/** The suggestion follows the protocol, unless the user wrote another address. */
export function withProtocol(
  values: FormValues,
  protocol: AiProtocol,
): FormValues {
  const suggested =
    values.baseUrl.trim() === '' ||
    PROTOCOLS.some(({ baseUrl }) => baseUrl === values.baseUrl);
  return {
    ...values,
    protocol,
    baseUrl: suggested ? protocolInfo(protocol).baseUrl : values.baseUrl,
  };
}

/** An address as the API stores it, to see whether it is another one. */
function normalized(baseUrl: string): string {
  try {
    const url = new URL(baseUrl.trim());
    return `${url.origin}${url.pathname.replace(/\/+$/, '')}`;
  } catch {
    return baseUrl.trim();
  }
}

/** Whether the stored key may no longer be used: another protocol or address. */
export function hasMoved(values: FormValues, stored: AiProvider): boolean {
  return (
    values.protocol !== stored.protocol ||
    normalized(values.baseUrl) !== stored.baseUrl
  );
}

/** Whether a test of the stored profile would test what the form shows. */
export function testsAsStored(values: FormValues, stored: AiProvider): boolean {
  return (
    values.protocol === stored.protocol &&
    values.baseUrl.trim() === stored.baseUrl &&
    values.model.trim() === stored.model &&
    values.temperature === stored.temperature &&
    values.timeoutMs === stored.timeoutMs
  );
}

type Checked<T> = { ok: true; input: T } | { ok: false; errors: FieldErrors };

function fieldErrors(
  issues: readonly { path: PropertyKey[] }[],
  language: Language,
): FieldErrors {
  const errors: FieldErrors = {};
  for (const { path } of issues) {
    const field = String(path[0]);
    // The schema's own message is in English, and may not be shown.
    if (Object.hasOwn(FIELD_COPY.vi, field)) {
      errors[field as FieldName] = FIELD_COPY[language][field as FieldName];
    }
  }
  return errors;
}

/** Settings with a key: a new profile, or a test of what the form shows. */
export function checkWithKey(
  values: FormValues,
  language: Language = 'vi',
): Checked<CreateAiProviderInput> {
  const parsed = createAiProviderInputSchema.safeParse(values);
  return parsed.success
    ? { ok: true, input: parsed.data }
    : { ok: false, errors: fieldErrors(parsed.error.issues, language) };
}

/** A change of a stored profile. */
export function checkChange(
  values: FormValues,
  stored: AiProvider,
  language: Language = 'vi',
): Checked<UpdateAiProviderInput> {
  if (values.apiKey.trim() === '' && hasMoved(values, stored)) {
    return { ok: false, errors: { apiKey: NOTES[language].keyAgain } };
  }
  const parsed = updateAiProviderInputSchema.safeParse(values);
  return parsed.success
    ? { ok: true, input: parsed.data }
    : { ok: false, errors: fieldErrors(parsed.error.issues, language) };
}

export const TIMEOUTS_MS = [5000, 10_000, 15_000, 20_000, 30_000] as const;

/** The usual choices, and the stored one when it is none of them. */
export function timeoutChoices(current: number): number[] {
  return [...new Set([...TIMEOUTS_MS, current])].sort((a, b) => a - b);
}
