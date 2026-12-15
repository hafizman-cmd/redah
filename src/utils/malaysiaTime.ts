
const MYT_OFFSET_MS = 8 * 60 * 60 * 1000;

export function malaysiaTimestamp(time: string): number {
  return Date.parse(/^\d{4}-\d{2}-\d{2}T\d\d:\d\d(?::\d\d(?:\.\d+)?)?$/.test(time)
    ? `${time}+08:00`
    : time);
}

export function malaysiaIsoTime(timestamp: number): string {
  return new Date(timestamp + MYT_OFFSET_MS).toISOString().slice(0, 16);
}

export function warningOverlaps(
  warning: { validFrom?: string; validTo?: string },
  start: number,
  end: number
): boolean {
  const from = malaysiaTimestamp(warning.validFrom ?? '');
  const to = malaysiaTimestamp(warning.validTo ?? '');
  return (!Number.isFinite(from) || from < end) && (!Number.isFinite(to) || to > start);
}
