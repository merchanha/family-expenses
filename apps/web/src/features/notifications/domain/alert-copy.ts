import { hasStructuredValues, type Notification } from '@tandem/shared';
import { i18n } from '@/lib/i18n';
import { formatMoney, formatPercent } from '@/lib/money';
import { dayRangeLabel, monthInText } from '@/lib/month';

export interface AlertCopy {
  title: string;
  description: string;
}

/**
 * Title and description of an alert in the viewer's language (P7-008), built from the structured
 * values the API stored (`metadata`, P7-002) with the locale formatters. The web only formats: every
 * amount and % is the stored decimal string. Types or value versions the web doesn't know, and rows
 * without values, show the stored English text as is (PO #62).
 */
export function alertCopy(n: Notification): AlertCopy {
  const stored = { title: n.title, description: n.description };
  // Rows from before P7 have no `version`; unknown versions and other types keep the stored text (PO #62).
  if (!n.metadata || !hasStructuredValues(n.metadata)) return stored;
  switch (n.type) {
    case 'BUDGET_THRESHOLD': {
      const m = n.metadata;
      const money = (v: string) => formatMoney(v, { currency: m.currency ?? 'ARS' });
      return {
        title:
          m.threshold === 100
            ? i18n.t('notifications:alert.budgetTitleReached', { category: m.categoryName })
            : i18n.t('notifications:alert.budgetTitle', { category: m.categoryName, threshold: m.threshold }),
        description: i18n.t('notifications:alert.budgetDescription', {
          spent: money(m.spent),
          budget: money(m.budget),
          month: monthInText(m),
          percent: formatPercent(m.utilization),
        }),
      };
    }
    case 'SPENDING_INCREASE': {
      const m = n.metadata;
      const money = (v: string) => formatMoney(v, { currency: m.currency ?? 'ARS' });
      const percent = formatPercent(m.variancePercent);
      return {
        title:
          m.scope === 'CATEGORY' && m.categoryName
            ? i18n.t('notifications:alert.spendingTitleCategory', { category: m.categoryName, percent })
            : i18n.t('notifications:alert.spendingTitleTotal', { percent }),
        description: i18n.t('notifications:alert.spendingDescription', {
          current: money(m.current),
          currentRange: dayRangeLabel({ from: m.currentFrom, to: m.currentTo }),
          previous: money(m.previous),
          previousRange: dayRangeLabel({ from: m.previousFrom, to: m.previousTo }),
        }),
      };
    }
    case 'GOAL_MILESTONE': {
      const m = n.metadata;
      const money = (v: string) => formatMoney(v, { currency: m.currency ?? 'ARS' });
      return {
        title:
          m.milestone === 100
            ? i18n.t('notifications:alert.goalTitleReached', { goal: m.goalName })
            : i18n.t('notifications:alert.goalTitle', { goal: m.goalName, milestone: m.milestone }),
        description: i18n.t('notifications:alert.goalDescription', {
          current: money(m.currentAmount),
          target: money(m.targetAmount),
          percent: formatPercent(m.progressPercent),
        }),
      };
    }
    default:
      return stored;
  }
}
