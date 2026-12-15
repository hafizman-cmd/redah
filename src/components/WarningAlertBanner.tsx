import { useState } from 'react';
import { deduplicateWarnings } from '../api/weatherClient';
import type { AirQualityData, MetMalaysiaWarning } from '../types/weather';
import { formatIsoTimeShort, formatShortDate } from '../utils/weatherFormatters';

interface WarningAlertBannerProps {
  warnings: MetMalaysiaWarning[];
  airQuality: AirQualityData;
}

function formatIssuedCompact(issuedAt: string): string {
  if (!issuedAt) return '';
  if (issuedAt.includes('T') && issuedAt.length >= 16) {
    const [datePart] = issuedAt.split('T');
    const { dateLabel } = formatShortDate(datePart);
    const timeLabel = formatIsoTimeShort(issuedAt);
    return dateLabel ? `${dateLabel}, ${timeLabel}` : timeLabel;
  }
  return issuedAt;
}

function splitWarningSections(text: string): string[] {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized) return [];
  return normalized
    .split(/(?=\bSECTION\s+[A-Z]:)/i)
    .map((part) => part.trim())
    .filter(Boolean);
}

export function WarningAlertBanner({
  warnings,
  airQuality,
}: WarningAlertBannerProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const uniqueWarnings = deduplicateWarnings(warnings);

  const showHazeAlert =
    airQuality.hazeLevel === 'Unhealthy for Sensitive Groups' ||
    airQuality.hazeLevel === 'Unhealthy';

  if (uniqueWarnings.length === 0 && !showHazeAlert) {
    return null;
  }

  return (
    <section aria-label="Weather and haze advisories" className="field-alerts space-y-2">
      {uniqueWarnings.length > 0 && (
        <div className="divide-y divide-rose-500/20 overflow-hidden rounded-xl border border-rose-500/50 bg-rose-50 text-rose-950 dark:divide-rose-500/25 dark:border-rose-500/45 dark:bg-rose-950/45 dark:text-rose-100">
          {uniqueWarnings.map((warning) => {
            const isOpen = expandedId === warning.id;
            const compactIssued = formatIssuedCompact(warning.issuedAt);
            const sections = splitWarningSections(warning.text);

            return (
              <div key={warning.id}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setExpandedId(isOpen ? null : warning.id)}
                  className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left transition hover:bg-rose-100/70 dark:hover:bg-rose-950/70"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold">MET Malaysia warning</p>
                    <p className="text-sm font-bold [overflow-wrap:anywhere]">{warning.heading}</p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {compactIssued && (
                      <span
                        title={warning.issuedAt}
                        className="tabular-nums text-[11px] text-rose-800 dark:text-rose-300"
                      >
                        {compactIssued}
                      </span>
                    )}
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 16 16"
                      fill="none"
                      aria-hidden="true"
                      className={`shrink-0 text-rose-700 transition-transform dark:text-rose-300 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    >
                      <path
                        d="M4 6L8 10L12 6"
                        stroke="currentColor"
                        strokeWidth="1.6"
                        strokeLinecap="square"
                      />
                    </svg>
                  </div>
                </button>

                {isOpen && (
                  <div className="space-y-1.5 border-t border-rose-500/20 bg-white/75 px-3 py-2.5 text-xs leading-relaxed text-rose-950 dark:border-rose-500/20 dark:bg-slate-950/55 dark:text-rose-200">
                    {sections.length > 0 ? (
                      sections.map((section, idx) => (
                        <p key={idx}>{section}</p>
                      ))
                    ) : (
                      <p>No additional bulletin details provided.</p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {showHazeAlert && (
        <div className="rounded-xl border border-amber-500/60 bg-amber-50 px-3 py-2 text-amber-950 dark:border-amber-500/50 dark:bg-amber-950/40 dark:text-amber-100">
          <h3 className="text-sm font-bold">Haze · {airQuality.hazeLevel}</h3>
          <p className="mt-1 text-xs">Limit strenuous outdoor activity if sensitive to haze.</p>
          <details className="mt-1 text-xs">
            <summary className="font-semibold">Air quality readings</summary>
            <p className="mt-1 tabular-nums">
              US AQI {airQuality.usAqi ?? '--'} · PM2.5{' '}
              {airQuality.pm2_5 !== null ? `${airQuality.pm2_5.toFixed(1)} µg/m³` : '--'}
            </p>
          </details>
        </div>
      )}
    </section>
  );
}
