/**
 * Parts of the redesign that are built and not yet open (ADR-047). Constants of
 * the build: nothing on the device can turn one on.
 */
export const FEATURES: {
  /** The choice of a theme; it opens once every screen has landed (ADR-043). */
  readonly themeChoice: boolean;
  /** "Quản lý ví", whose screen is not built (part 13 of the redesign). */
  readonly walletManagement: boolean;
} = {
  themeChoice: false,
  walletManagement: false,
};
