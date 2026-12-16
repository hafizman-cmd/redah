import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  getAndroidApkUrl, getInstallPlatform, hasSeenInstallWelcome, markInstallWelcomeSeen,
} from '../utils/install';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const RELEASE_APK_URL = 'https://github.com/hafizman-cmd/redah/releases/download/v0.1.0/Redah.apk';

function isStandalone() {
  return window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export function InstallSettings() {
  const platform = getInstallPlatform(navigator);
  const apkUrl = getAndroidApkUrl(import.meta.env.VITE_REDAH_APK_URL, window.location.origin)
    ?? RELEASE_APK_URL;
  const [installed, setInstalled] = useState(isStandalone);
  const [view, setView] = useState<'welcome' | 'settings' | null>(() =>
    !isStandalone() && !hasSeenInstallWelcome(window) ? 'welcome' : null);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installing, setInstalling] = useState(false);
  const [installError, setInstallError] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    function onInstallPrompt(event: Event) {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    }

    function onAppInstalled() {
      setInstalled(true);
      setInstallPrompt(null);
      setInstallError(false);
    }

    window.addEventListener('beforeinstallprompt', onInstallPrompt);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onInstallPrompt);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!view || !dialog) return;
    dialog.showModal();
    if (view === 'welcome') markInstallWelcomeSeen(window);
    return () => dialog.close();
  }, [view]);

  async function installFromBrowser() {
    if (!installPrompt || installing) return;
    setInstalling(true);
    setInstallPrompt(null);
    setInstallError(false);
    try {
      await installPrompt.prompt();
      const { outcome } = await installPrompt.userChoice;
      if (outcome === 'accepted') setInstalled(true);
    } catch {
      setInstallError(true);
    } finally {
      setInstalling(false);
    }
  }

  return (
    <>
      <button type="button" className="control settings-control" aria-label="Settings"
        aria-haspopup="dialog" aria-controls="install-settings" aria-expanded={view !== null}
        onClick={() => setView('settings')}>
        <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor"
          strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M10 3h4l.6 2.5 1.5.9 2.5-.7 2 3.4-1.9 1.8v2.2l1.9 1.8-2 3.4-2.5-.7-1.5.9L14 21h-4l-.6-2.5-1.5-.9-2.5.7-2-3.4 1.9-1.8v-2.2L3.4 9.1l2-3.4 2.5.7 1.5-.9L10 3Z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      </button>
      <dialog id="install-settings" className="install-dialog panel" ref={dialogRef}
        aria-labelledby="install-heading" onCancel={(event) => {
          event.preventDefault();
          setView(null);
        }}>
        <div className="install-heading">
          <img src="/icon-192.svg" width="40" height="40" alt="" />
          <h2 id="install-heading">{view === 'welcome' ? 'Welcome to Redah' : 'Install Redah'}</h2>
        </div>
        {view === 'welcome' && (
          <p className="install-intro">Use Redah in your browser or add it to your device for quicker access.</p>
        )}
        <div className="install-options">
          {platform === 'android' && (
            <section className="install-option" aria-labelledby="apk-heading">
              <h3 id="apk-heading">Android APK</h3>
              <a className="control" href={apkUrl} download>Download APK</a>
            </section>
          )}
          {installed ? (
            <p className="install-option" role="status">Redah is installed on this device.</p>
          ) : platform !== 'ios' && (
            <section className="install-option" aria-labelledby="browser-install-heading">
              <h3 id="browser-install-heading">Install the web app</h3>
              {installPrompt || installing ? (
                <button type="button" className="control" disabled={installing}
                  onClick={() => void installFromBrowser()}>
                  {installing ? 'Opening installer…' : 'Install from browser'}
                </button>
              ) : (
                <p role={installError ? 'status' : undefined}>
                  {installError && 'The install prompt couldn’t open. '}
                  {platform === 'android'
                    ? 'In Chrome, open the menu, tap Add to Home screen, then choose Install if offered.'
                    : 'Look for an install option in your browser menu.'}
                  {' If installation is unavailable in Incognito, open Redah in a regular tab.'}
                </p>
              )}
            </section>
          )}
          {!installed && platform !== 'desktop' && (
            <details className="install-option install-shortcut">
              <summary>How to add a home screen shortcut</summary>
              {platform === 'android' ? (
                <ol>
                  <li>Open Redah in a regular Chrome tab and tap the <strong>⋮</strong> menu.</li>
                  <li>Tap <strong>Add to Home screen</strong>, then choose <strong>Create shortcut</strong> if offered.</li>
                  <li>Confirm to add Redah to your home screen.</li>
                </ol>
              ) : (
                <ol>
                  <li>Open Redah in Safari and tap <strong>Share</strong>.</li>
                  <li>Choose <strong>Add to Home Screen</strong>.</li>
                  <li>If offered, turn off <strong>Open as Web App</strong> for a browser shortcut, then tap <strong>Add</strong>.</li>
                </ol>
              )}
            </details>
          )}
        </div>
        <button type="button" className="control install-close" onClick={() => setView(null)}>
          {view === 'welcome' ? 'Continue in browser' : 'Done'}
        </button>
      </dialog>
    </>
  );
}
