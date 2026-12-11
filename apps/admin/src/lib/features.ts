/** Constants of the build: nothing on the device can turn one on. */
export const FEATURES: {
  /**
   * The choice of a display language. Closed until the web app opens its own:
   * while it is closed the admin app is Vietnamese (ADR-090).
   */
  readonly languageChoice: boolean;
} = {
  languageChoice: false,
};
