/**
 * Whether this device names its keys as Apple does (ADR-027). Every browser
 * fills `navigator.platform`, deprecated as it is, while `userAgentData` is
 * missing in WebKit. An unknown device counts as another one: Ctrl works on
 * every device.
 */
export function isApplePlatform(): boolean {
  return /^(mac|iphone|ipad|ipod)/i.test(globalThis.navigator?.platform ?? '');
}
