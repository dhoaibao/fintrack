import { z } from 'zod';

/** The display languages (ADR-090). An account keeps one of them. */
export const LANGUAGES = ['vi', 'en'] as const;

export const languageSchema = z.enum(LANGUAGES);

export type Language = z.infer<typeof languageSchema>;

/** What someone who never chose sees. */
export const DEFAULT_LANGUAGE: Language = 'vi';
