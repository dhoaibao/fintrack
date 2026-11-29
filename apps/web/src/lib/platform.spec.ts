import { afterEach, describe, expect, it, vi } from 'vitest';
import { isApplePlatform } from './platform.js';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('isApplePlatform', () => {
  it.each([
    ['MacIntel', true],
    ['iPhone', true],
    ['iPad', true],
    ['iPod', true],
    ['Win32', false],
    ['Linux x86_64', false],
    ['Linux armv8l', false],
    ['', false],
  ])('reads %j as %s', (platform, apple) => {
    vi.spyOn(navigator, 'platform', 'get').mockReturnValue(platform);

    expect(isApplePlatform()).toBe(apple);
  });

  it('takes a device that says nothing as not Apple', () => {
    vi.stubGlobal('navigator', undefined);

    expect(isApplePlatform()).toBe(false);
  });
});
