/** Where screen S07 lives. Its own file, so that links need no screen. */
export const AI_PROVIDERS_PATH = '/settings/ai-providers';

export interface AiProvidersSearch {
  /** The open form: "new", or the id of the profile that is edited. */
  provider?: string;
}
