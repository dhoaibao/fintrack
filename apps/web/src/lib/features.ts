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
  /** "Quản lý ví", whose screen is not built (part 13 of the redesign). */
  readonly walletManagement: boolean;
} = {
  themeChoice: true,
  walletManagement: false,
};
