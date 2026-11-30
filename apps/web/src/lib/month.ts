import { DEFAULT_TIMEZONE } from '@tandem/shared';
import { currentLocaleTag, i18n } from '@/lib/i18n/i18n';

/** A calendar month, as the API's `year` + `month` (1–12) period query. */
export interface YearMonth {
  year: number;
  month: number;
}

const PARAM = /^(\d{4})-(0[1-9]|1[0-2])$/;

/** `?month=2026-11` → { year: 2026, month: 11 }; anything else → null. */
export function parseMonthParam(value: string | null | undefined): YearMonth | null {
  const m = value ? PARAM.exec(value) : null;
  return m ? { year: Number(m[1]), month: Number(m[2]) } : null;
}

export function toMonthParam({ year, month }: YearMonth): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}`;
}

export function shiftMonth({ year, month }: YearMonth, delta: number): YearMonth {
  const index = year * 12 + (month - 1) + delta;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

export function compareMonths(a: YearMonth, b: YearMonth): number {
  return a.year * 12 + a.month - (b.year * 12 + b.month);
}

/** The current month in the household's timezone (BUSINESS_RULES: reporting uses the household timezone). */
export function currentMonth(timeZone: string = DEFAULT_TIMEZONE, now: Date = new Date()): YearMonth {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: 'numeric' }).formatToParts(now);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return { year: get('year'), month: get('month') };
}

/** Today as `YYYY-MM-DD` in the household's timezone (default transaction date). */
export function todayIso(timeZone: string = DEFAULT_TIMEZONE, now: Date = new Date()): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

/** "Noviembre 2026" / "November 2026" in the active language (first letter capitalized, PO #64). */
export function monthLabel({ year, month }: YearMonth, locale: string = currentLocaleTag()): string {
  // Midday UTC on the 15th avoids any timezone rolling the month over.
  const date = new Date(Date.UTC(year, month - 1, 15, 12));
  const name = new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' }).format(date);
  return `${name.charAt(0).toUpperCase()}${name.slice(1)} ${year}`;
}

/**
 * A month inside running text: Spanish lowercase "noviembre de 2026", English "November 2026".
 * Headers and labels keep `monthLabel` ("Noviembre 2026").
 */
export function monthInText({ year, month }: YearMonth, locale: string = currentLocaleTag()): string {
  if (!locale.startsWith('es')) return monthLabel({ year, month }, locale);
  const date = new Date(Date.UTC(year, month - 1, 15, 12));
  const name = new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' }).format(date).toLowerCase();
  return `${name} de ${year}`;
}

/** Short month name in the active language ("nov" / "Nov"), for chart axes and compact labels. */
export function shortMonthName(month: number, locale: string = currentLocaleTag()): string {
  return new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2000, month - 1, 15, 12)));
}

/** "1–21 nov" / "Nov 1–21" inside one month; "30 oct – 2 nov" / "Oct 30 – Nov 2" otherwise. Calendar dates. */
export function dayRangeLabel({ from, to }: { from: string; to: string }): string {
  const [fy, fm, fd] = from.split('-').map(Number);
  const [ty, tm, td] = to.split('-').map(Number);
  if (!fy || !fm || !fd || !ty || !tm || !td) return `${from} – ${to}`;
  if (fy === ty && fm === tm) {
    return fd === td
      ? i18n.t('common:dayRange.sameDay', { month: shortMonthName(fm), day: fd })
      : i18n.t('common:dayRange.sameMonth', { month: shortMonthName(fm), from: fd, to: td });
  }
  return i18n.t('common:dayRange.crossMonth', { fromMonth: shortMonthName(fm), fromDay: fd, toMonth: shortMonthName(tm), toDay: td });
}

const NUMERIC_DATE: Intl.DateTimeFormatOptions = { day: '2-digit', month: '2-digit', year: 'numeric' };

/**
 * A `YYYY-MM-DD` calendar date for display in the active language: es-AR "30/11/2026", en-US
 * "11/30/2026" (PO #64). Treated as a calendar date, not an instant (apps/web/CLAUDE.md §9).
 */
export function formatCalendarDate(iso: string, options: Intl.DateTimeFormatOptions = NUMERIC_DATE, locale: string = currentLocaleTag()): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  return new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, d, 12)));
}
