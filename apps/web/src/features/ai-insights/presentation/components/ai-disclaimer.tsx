import { Info } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { aiDisclaimer } from '@/features/ai-insights/domain/ai-display';
import { cn } from '@/lib/utils';

/** "Suggestions only — you decide" note (PO #51). */
export function AiDisclaimer({ className }: { className?: string }) {
  useTranslation('ai'); // re-render on language change
  return (
    <p className={cn('flex items-start gap-1.5 text-body-sm text-on-surface-variant', className)}>
      <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
      <span>{aiDisclaimer()}</span>
    </p>
  );
}
