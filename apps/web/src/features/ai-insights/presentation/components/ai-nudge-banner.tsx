import { ArrowRight, Sparkles, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useAuthenticatedSession } from '@/lib/auth/session-context';
import type { YearMonth } from '@/lib/month';
import { useAiStatus } from '@/features/ai-insights/application/use-ai-status';
import { useMonthlySummary } from '@/features/ai-insights/application/use-monthly-summary';
import { useNudgeDismissal } from '@/features/ai-insights/application/use-nudge-dismissal';
import { nudgeHighlight } from '@/features/ai-insights/domain/ai-display';

interface AiNudgeBannerProps {
  month: YearMonth;
  /** Current search (`?month=…`) kept on the "View insights" link. */
  search: string;
}

/**
 * Dashboard "Tandem AI Co-Pilot" nudge (PO #54). Reads the cached monthly summary only — it never
 * generates one — and renders nothing when AI is off or unavailable, there is no summary, the
 * summary fails to load, or this user dismissed it for this month. No action buttons.
 */
export function AiNudgeBanner({ month, search }: AiNudgeBannerProps) {
  const { user } = useAuthenticatedSession();
  const { t } = useTranslation('ai');
  const status = useAiStatus();
  const usable = status.data?.enabled === true && status.data.available;
  const summary = useMonthlySummary(month, usable);
  const { dismissed, dismiss } = useNudgeDismissal(user.id, month);
  const highlight = usable ? nudgeHighlight(summary.data) : null;

  if (!highlight || dismissed) return null;

  return (
    <aside
      aria-label={t('nudge.label')}
      className="flex items-start gap-space-md rounded-lg border border-secondary-fixed-dim bg-secondary-fixed/40 p-space-md md:items-center"
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-base bg-surface-container-lowest text-secondary shadow-level-1">
        <Sparkles className="size-5" aria-hidden="true" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1 md:flex-row md:items-center md:gap-space-md">
        <div className="min-w-0 flex-1">
          <p className="text-label-sm uppercase text-secondary">{t('nudge.eyebrow')}</p>
          <p className="text-body-md text-on-surface">{highlight.text}</p>
        </div>
        <Link
          to={{ pathname: '/insights', search }}
          className="flex min-h-10 pointer-coarse:min-h-11 w-fit shrink-0 items-center gap-1 text-label-md text-secondary hover:underline"
        >
          {t('nudge.view')}
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </div>
      <Button variant="ghost" size="icon-sm" onClick={dismiss} aria-label={t('nudge.dismiss')} className="shrink-0">
        <X aria-hidden="true" />
      </Button>
    </aside>
  );
}
