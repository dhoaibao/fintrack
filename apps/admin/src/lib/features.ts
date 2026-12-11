/** Constants of the build: nothing on the device can turn one on. */
export const FEATURES: {
  /**
   * The choice of a display language, open together with the web app's
   * (ADR-090). Closed, the admin app is Vietnamese whatever an account holds.
   */
  readonly languageChoice: boolean;
} = {
  languageChoice: true,
};
