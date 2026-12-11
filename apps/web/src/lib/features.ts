/**
 * Parts of the redesign that are built and not yet open (ADR-047). Constants of
 * the build: nothing on the device can turn one on.
 */
export const FEATURES: {
  /**
   * The choice of a theme. The script in index.html reads it before the first
   * paint, so closing the choice again also takes that script out (ADR-059).
   */
  readonly themeChoice: boolean;
  /**
   * The way to S10: Ví of the sidebar, the rail, and the palette, and "Quản lý
   * ví" of the account menu on a phone (ADR-065, ADR-084).
   */
  readonly walletManagement: boolean;
  /**
   * The choice of a display language, open now that every screen and email has
   * both (ADR-090). Closed, the app is Vietnamese whatever an account holds.
   */
  readonly languageChoice: boolean;
} = {
  themeChoice: true,
  walletManagement: true,
  languageChoice: true,
};
