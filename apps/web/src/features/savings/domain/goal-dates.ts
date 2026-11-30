import { i18n } from '@/lib/i18n';
import { shortMonthName } from '@/lib/month';

/**
 * Calendar-date helpers for savings goals (PO #41/#42). Date math only: nothing here touches money,
 * progress or forecasts (#43). Dates are `YYYY-MM-DD` calendar dates, never instants.
 */

interface CalendarDate {
  year: number;
  month: number; // 1–12
  day: number;
}

function parseIso(iso: string): CalendarDate {
  const [year = 0, month = 0, day = 0] = iso.split('-').map(Number);
  return { year, month, day };
}

function toIso({ year, month, day }: CalendarDate): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** `today` + N months, clamping the day (31 Aug + 6 months → 28/29 Feb). Fills the 6 months / 1 year chips. */
export function addMonthsIso(iso: string, months: number): string {
  const { year, month, day } = parseIso(iso);
  const index = year * 12 + (month - 1) + months;
  const y = Math.floor(index / 12);
  const m = (index % 12) + 1;
  return toIso({ year: y, month: m, day: Math.min(day, daysInMonth(y, m)) });
}

function dayNumber({ year, month, day }: CalendarDate): number {
  return Date.UTC(year, month - 1, day) / 86_400_000;
}

/** "jul 2027" / "Jul 2027" in the active language. */
function shortMonthYear({ year, month }: CalendarDate): string {
  return `${shortMonthName(month)} ${year}`;
}

/** Whole calendar months from `from` to `to` (a month counts once its day is reached). */
function fullMonthsBetween(from: CalendarDate, to: CalendarDate): number {
  return to.year * 12 + to.month - (from.year * 12 + from.month) - (to.day < from.day ? 1 : 0);
}

export interface TargetDateDisplay {
  /** "Meta: jul 2027 · faltan 8 meses" / "Target Jul 2027 · 8 months left", "Target date passed". */
  label: string;
  passed: boolean;
}

/**
 * The goal card's target line (#41). "Target date passed" only when the date is before today and
 * the goal isn't completed; a completed goal just shows its target month. `null` with no target date.
 */
export function targetDateDisplay(targetDate: string | null, today: string, completed: boolean): TargetDateDisplay | null {
  if (!targetDate) return null;
  const target = parseIso(targetDate);
  const now = parseIso(today);
  const base = i18n.t('savings:target.base', { month: shortMonthYear(target) });
  if (completed) return { label: base, passed: false };
  const days = dayNumber(target) - dayNumber(now);
  if (days < 0) return { label: i18n.t('savings:target.passed'), passed: true };
  if (days === 0) return { label: i18n.t('savings:target.dueToday', { base }), passed: false };
  const months = fullMonthsBetween(now, target);
  if (months < 1) return { label: i18n.t('savings:target.daysLeft', { base, count: days }), passed: false };
  return { label: i18n.t('savings:target.monthsLeft', { base, count: months }), passed: false };
}
