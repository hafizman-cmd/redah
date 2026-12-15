import { describe, expect, it } from 'vitest';
import type { MetMalaysiaWarning } from '../../types/weather';
import { deduplicateWarnings, parseRawWarnings } from '../weatherClient';

describe('MET Malaysia warning deduplication and parsing', () => {
  it('collapses duplicate warnings with identical heading and body text while keeping newest issuedAt', () => {
    const olderDuplicate: MetMalaysiaWarning = {
      id: 'warn-1',
      heading: 'FIRST CATEGORY WARNING ON STRONG WINDS AND ROUGH SEAS',
      text: 'SECTION A: FOR MALAYSIAN WATERS ... Selangor ...',
      issuedAt: '2026-12-14T15:30:00',
    };
    const newerDuplicate: MetMalaysiaWarning = {
      id: 'warn-2',
      heading: '  FIRST CATEGORY WARNING ON STRONG WINDS   AND ROUGH SEAS ',
      text: 'SECTION A: FOR MALAYSIAN WATERS  ... Selangor ...',
      issuedAt: '2026-12-14T15:35:00',
    };
    const thunderstorm: MetMalaysiaWarning = {
      id: 'warn-3',
      heading: 'THUNDERSTORMS WARNING',
      text: 'Thunderstorms, heavy rain and strong winds over Selangor.',
      issuedAt: '2026-12-14T15:40:00',
    };

    const result = deduplicateWarnings([olderDuplicate, newerDuplicate, thunderstorm]);

    expect(result).toHaveLength(2);
    expect(result[0].heading).toBe('THUNDERSTORMS WARNING');
    expect(result[1].issuedAt).toBe('2026-12-14T15:35:00');
  });

  it('deduplicates raw API records, filters expired warnings, and assigns unique IDs', () => {
    const futureValidTo = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    const pastValidTo = new Date(Date.now() - 60 * 60 * 1000).toISOString();

    const payload = [
      {
        warning_issue: { issued: '2026-12-14T15:30:00' },
        heading_en: 'FIRST CATEGORY WARNING ON STRONG WINDS AND ROUGH SEAS',
        text_en: 'Strong winds over waters of Selangor.',
        valid_to: futureValidTo,
      },
      {
        warning_issue: { issued: '2026-12-14T15:30:00' },
        heading_en: 'FIRST CATEGORY WARNING ON STRONG WINDS AND ROUGH SEAS',
        text_en: 'Strong winds over waters of Selangor.',
        valid_to: futureValidTo,
      },
      {
        warning_issue: { issued: '2026-12-14T15:40:00' },
        heading_en: 'THUNDERSTORMS WARNING',
        text_en: 'Thunderstorms over Selangor.',
        valid_to: futureValidTo,
      },
      {
        warning_issue: { issued: '2026-12-14T10:00:00' },
        heading_en: 'EXPIRED WARNING',
        text_en: 'Should be filtered out.',
        valid_to: pastValidTo,
      },
    ];

    const parsed = parseRawWarnings(payload);
    expect(parsed).toHaveLength(2);
    expect(parsed.map((w) => w.heading)).toEqual([
      'THUNDERSTORMS WARNING',
      'FIRST CATEGORY WARNING ON STRONG WINDS AND ROUGH SEAS',
    ]);
    expect(new Set(parsed.map((w) => w.id)).size).toBe(2);
  });
});
