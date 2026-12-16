import { describe, expect, it, vi } from 'vitest';
import { getAndroidApkUrl, getInstallPlatform, hasSeenInstallWelcome, markInstallWelcomeSeen } from '../install';

function createStorage(): Storage {
  const values = new Map<string, string>();
  return {
    get length() { return values.size; },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => [...values.keys()][index] ?? null,
    removeItem: (key) => { values.delete(key); },
    setItem: (key, value) => { values.set(key, value); },
  };
}

describe('installation options', () => {
  it.each([
    ['iPhone', 'iPhone', 5, 'ios'],
    ['Macintosh', 'MacIntel', 5, 'ios'],
    ['Macintosh', 'MacIntel', 0, 'desktop'],
    ['Linux; Android 14', 'Linux armv8l', 5, 'android'],
  ])('detects the platform for %s on %s with %i touch points', (userAgent, platform, maxTouchPoints, expected) => {
    expect(getInstallPlatform({ userAgent, platform, maxTouchPoints })).toBe(expected);
  });

  it('offers a download only with a supported URL', () => {
    const origin = 'https://redah.example';
    expect(getAndroidApkUrl(undefined, origin)).toBeNull();
    expect(getAndroidApkUrl(' ', origin)).toBeNull();
    expect(getAndroidApkUrl('/redah.apk', origin)).toBe('https://redah.example/redah.apk');
    expect(getAndroidApkUrl('https://downloads.example/redah.apk', origin))
      .toBe('https://downloads.example/redah.apk');
    expect(getAndroidApkUrl('javascript:void(0)', origin)).toBeNull();
    expect(getAndroidApkUrl('http://downloads.example/redah.apk', origin)).toBeNull();
  });

  it('remembers that the welcome was shown', () => {
    const browser = { localStorage: createStorage(), sessionStorage: createStorage() };
    expect(hasSeenInstallWelcome(browser)).toBe(false);
    markInstallWelcomeSeen(browser);
    expect(hasSeenInstallWelcome({ ...browser, sessionStorage: createStorage() })).toBe(true);
  });

  it('uses session storage if local storage is blocked', () => {
    const localStorage = createStorage();
    vi.spyOn(localStorage, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    vi.spyOn(localStorage, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    const browser = { localStorage, sessionStorage: createStorage() };
    expect(hasSeenInstallWelcome(browser)).toBe(false);
    markInstallWelcomeSeen(browser);
    expect(hasSeenInstallWelcome(browser)).toBe(true);
  });
});
