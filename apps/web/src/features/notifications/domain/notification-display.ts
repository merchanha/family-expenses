import type { Notification } from '@tandem/shared';
import { toMonthParam } from '@/lib/month';

/**
 * Pure display rules for notifications (PO decisions #29/#30). Titles and descriptions arrive
 * formatted from the server and are shown as-is; nothing here touches money.
 */

export type NotificationTone = 'warning' | 'negative' | 'spending' | 'positive' | 'neutral';

export interface NotificationToneDisplay {
  tone: NotificationTone;
  /** Short text tag, so color is never the only signal. */
  label: string;
  /** Icon chip background + foreground. */
  icon: string;
  /** Tag pill background + text. */
  tag: string;
}

const TONES: Record<NotificationTone, Omit<NotificationToneDisplay, 'label'>> = {
  warning: { tone: 'warning', icon: 'bg-warning-container text-warning-text', tag: 'bg-warning-container text-warning-text' },
  negative: { tone: 'negative', icon: 'bg-negative-container text-danger-text', tag: 'bg-negative-container text-danger-text' },
  spending: {
    tone: 'spending',
    icon: 'bg-secondary-fixed text-on-secondary-fixed',
    tag: 'bg-secondary-fixed text-on-secondary-fixed',
  },
  positive: { tone: 'positive', icon: 'bg-positive-container text-positive-text', tag: 'bg-positive-container text-positive-text' },
  neutral: { tone: 'neutral', icon: 'bg-surface-container text-on-surface-variant', tag: 'bg-surface-container text-on-surface-variant' },
};

/**
 * Budget 80/90 → amber, 100 → rose (P3 status colors); spending increases keep their own tone
 * (CLAUDE.md §13); goal milestones are green (#40).
 */
export function notificationTone(n: Notification): NotificationToneDisplay {
  switch (n.type) {
    case 'BUDGET_THRESHOLD': {
      const { threshold } = n.metadata;
      return threshold === 100
        ? { ...TONES.negative, label: 'Budget reached' }
        : { ...TONES.warning, label: `Budget ${threshold}%` };
    }
    case 'SPENDING_INCREASE':
      return { ...TONES.spending, label: 'Spending up' };
    case 'GOAL_MILESTONE': {
      const { milestone } = n.metadata;
      return { ...TONES.positive, label: milestone === 100 ? 'Goal reached' : `Goal ${milestone}%` };
    }
    default:
      return { ...TONES.neutral, label: 'Update' };
  }
}

/**
 * Where a card leads (PO #30): budget alerts → that month's envelopes, spending increases →
 * that month's Financial Progress, goal milestones → /goals (#40). Deactivated categories still open the month; no error.
 */
export function notificationLink(n: Notification): string | null {
  switch (n.type) {
    case 'BUDGET_THRESHOLD':
      return `/categories?month=${toMonthParam(n.metadata)}`;
    case 'SPENDING_INCREASE':
      return `/progress?month=${toMonthParam(n.metadata)}`;
    case 'GOAL_MILESTONE':
      return '/goals';
    default:
      return null;
  }
}

/** Unread badge text, capped at "99+". `null` = no badge. */
export function unreadBadgeLabel(count: number | undefined): string | null {
  if (!count || count <= 0) return null;
  return count > 99 ? '99+' : String(count);
}

export type DayGroup = 'TODAY' | 'YESTERDAY' | 'EARLIER';

export const DAY_GROUP_LABEL: Record<DayGroup, string> = { TODAY: 'Today', YESTERDAY: 'Yesterday', EARLIER: 'Earlier' };

/** `YYYY-MM-DD` of an instant in the household timezone. */
function calendarDate(instant: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(instant);
}

function previousCalendarDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y!, m! - 1, d! - 1)).toISOString().slice(0, 10);
}

/** Today / Yesterday / Earlier by calendar day in the household timezone. */
export function dayGroup(createdAt: string, timeZone: string, now: Date = new Date()): DayGroup {
  const day = calendarDate(new Date(createdAt), timeZone);
  const today = calendarDate(now, timeZone);
  if (day >= today) return 'TODAY';
  if (day === previousCalendarDate(today)) return 'YESTERDAY';
  return 'EARLIER';
}

/** Groups an already-sorted (newest first) list, keeping order and skipping empty groups. */
export function groupByDay<T extends { createdAt: string }>(
  items: T[],
  timeZone: string,
  now: Date = new Date(),
): { group: DayGroup; items: T[] }[] {
  const groups: { group: DayGroup; items: T[] }[] = [];
  for (const item of items) {
    const group = dayGroup(item.createdAt, timeZone, now);
    const last = groups.at(-1);
    if (last?.group === group) last.items.push(item);
    else groups.push({ group, items: [item] });
  }
  return groups;
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** "Just now", "5m ago", "2h ago", "3d ago", then a short date ("14 Nov") in the household timezone. */
export function relativeTime(createdAt: string, timeZone: string, now: Date = new Date()): string {
  const instant = new Date(createdAt);
  const diff = now.getTime() - instant.getTime();
  if (diff < MINUTE) return 'Just now';
  if (diff < HOUR) return `${Math.floor(diff / MINUTE)}m ago`;
  if (diff < DAY) return `${Math.floor(diff / HOUR)}h ago`;
  if (diff < 7 * DAY) return `${Math.floor(diff / DAY)}d ago`;
  return new Intl.DateTimeFormat('en-GB', { timeZone, day: 'numeric', month: 'short' }).format(instant);
}
