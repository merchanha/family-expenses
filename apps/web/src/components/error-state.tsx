import { AlertCircle, RotateCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { apiErrorMessage } from '@/lib/form-errors';
import { cn } from '@/lib/utils';

/** Human-readable message for a failed query (never raw JSON — apps/web/CLAUDE.md §15). */
export function queryErrorMessage(error: unknown): string {
  return apiErrorMessage(error);
}

interface ErrorStateProps {
  error: unknown;
  /** Usually the query's `refetch`. */
  onRetry?: () => void;
  title?: string;
  className?: string;
}

/** Inline query error with a retry button. */
export function ErrorState({ error, onRetry, title, className }: ErrorStateProps) {
  const { t } = useTranslation();
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center justify-center gap-space-sm rounded-lg border border-negative-border bg-negative-container px-space-lg py-space-xl text-center',
        className,
      )}
    >
      <AlertCircle className="size-6 text-negative" aria-hidden="true" />
      <p className="font-headline text-headline-sm text-on-surface">{title ?? t('states.couldNotLoad')}</p>
      <p className="max-w-sm text-body-md text-on-surface-variant">{queryErrorMessage(error)}</p>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry} className="mt-space-sm">
          <RotateCw aria-hidden="true" />
          {t('actions.tryAgain')}
        </Button>
      )}
    </div>
  );
}
