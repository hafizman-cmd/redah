import { useEffect, useState } from 'react';

interface StatusFooterProps {
  fetchedAt: number | null;
  isOnline: boolean;
  canInstall: boolean;
  onInstall: () => void;
  onDismissInstall: () => void;
}

function formatAgeLabel(fetchedAt: number | null, nowMs: number): string {
  if (!fetchedAt) return 'No forecast cached';
  const diffSeconds = Math.max(0, Math.floor((nowMs - fetchedAt) / 1000));
  if (diffSeconds < 60) return 'Updated just now';
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `Updated ${diffMinutes}m ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  return `Updated ${diffHours}h ${diffMinutes % 60}m ago`;
}

export function StatusFooter({
  fetchedAt,
  isOnline,
  canInstall,
  onInstall,
  onDismissInstall,
}: StatusFooterProps) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 30000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <footer className="space-y-3 pb-6">
      {canInstall && (
        <div className="panel flex flex-wrap items-center justify-between gap-3 p-3">
          <div className="text-xs text-slate-900 dark:text-slate-100">
            <span className="font-bold">Install Redah.</span> Open saved
            forecasts from your home screen.
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onInstall}
              className="control"
            >
              Install
            </button>
            <button
              type="button"
              onClick={onDismissInstall}
              className="control"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 px-1 py-2 text-xs text-[var(--muted)]">
        <div className="flex items-center gap-2 tabular-nums">
          <span
            aria-hidden="true"
            className={`inline-block h-2 w-2 rounded-full ${
              isOnline ? 'bg-emerald-500' : 'bg-rose-500'
            }`}
          />
          <span className="font-semibold">
            {isOnline ? 'Online' : 'Offline'}
          </span>
          <span>·</span>
          <span>{formatAgeLabel(fetchedAt, nowMs)}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span>
            Weather & AQI:{' '}
            <a
              href="https://open-meteo.com/"
              target="_blank"
              rel="noreferrer"
              className="underline hover:text-slate-900 dark:hover:text-slate-200"
            >
              Open-Meteo
            </a>{' '}
            (CC BY 4.0)
          </span>
          <span>·</span>
          <span>
            Warnings:{' '}
            <a
              href="https://data.gov.my/"
              target="_blank"
              rel="noreferrer"
              className="underline hover:text-slate-900 dark:hover:text-slate-200"
            >
              data.gov.my
            </a>{' '}
            (MET Malaysia)
          </span>
        </div>
      </div>
    </footer>
  );
}
