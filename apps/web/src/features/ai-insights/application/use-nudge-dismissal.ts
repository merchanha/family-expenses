import { useState } from 'react';
import { nudgeDismissKey } from '@/features/ai-insights/domain/ai-display';
import type { YearMonth } from '@/lib/month';

function read(key: string): boolean {
  try {
    return window.localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

/**
 * Dashboard nudge dismissal, per user and month, in localStorage (PO #54). A convenience only:
 * if storage is blocked the banner simply shows again next time.
 */
export function useNudgeDismissal(userId: string, month: YearMonth) {
  const key = nudgeDismissKey(userId, month);
  // Session-local record so a dismiss sticks even when storage throws.
  const [dismissedKeys, setDismissedKeys] = useState<ReadonlySet<string>>(() => new Set());
  const dismissed = dismissedKeys.has(key) || read(key);

  function dismiss() {
    try {
      window.localStorage.setItem(key, '1');
    } catch {
      // Storage unavailable (private mode, blocked): keep the in-memory dismissal.
    }
    setDismissedKeys((prev) => new Set(prev).add(key));
  }

  return { dismissed, dismiss };
}
