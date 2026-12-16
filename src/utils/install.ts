const WELCOME_KEY = 'redah:install_welcome_seen:v1';

type InstallDevice = {
  userAgent: string;
  platform: string;
  maxTouchPoints: number;
};

export function getInstallPlatform({ userAgent, platform, maxTouchPoints }: InstallDevice) {
  if (/iPhone|iPad|iPod/i.test(userAgent) || (platform === 'MacIntel' && maxTouchPoints > 1)) {
    return 'ios';
  }
  return /Android/i.test(userAgent) ? 'android' : 'desktop';
}

export function getAndroidApkUrl(configuredUrl: string | undefined, origin: string) {
  if (!configuredUrl?.trim()) return null;
  try {
    const url = new URL(configuredUrl, origin);
    if (url.protocol === 'https:' || (url.protocol === 'http:' && url.origin === origin)) {
      return url.href;
    }
  } catch {
    return null;
  }
  return null;
}

export function hasSeenInstallWelcome(browser: Pick<Window, 'localStorage' | 'sessionStorage'>) {
  return (['localStorage', 'sessionStorage'] as const).some((storage) => {
    try {
      return browser[storage].getItem(WELCOME_KEY) === '1';
    } catch {
      return false;
    }
  });
}

export function markInstallWelcomeSeen(browser: Pick<Window, 'localStorage' | 'sessionStorage'>) {
  for (const storage of ['localStorage', 'sessionStorage'] as const) {
    try {
      browser[storage].setItem(WELCOME_KEY, '1');
      return;
    } catch {
      // Use the next storage option when persistence is restricted.
    }
  }
}
