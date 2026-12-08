import { ArrowRight, Lightbulb } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import type { AiSuggestion } from '@tandem/shared';
import { AiText } from '@/features/ai-insights/presentation/components/ai-text';
import { suggestionDisplay } from '@/features/ai-insights/domain/ai-display';

interface SuggestionListProps {
  suggestions: AiSuggestion[];
  /** `?month=` etc. kept on the navigation links. */
  search: string;
}

/**
 * Suggestion cards (PO #50, #53b). Each offers at most a plain navigation link to the page where
 * the person can act themselves: never an apply, accept or one-click button.
 */
export function SuggestionList({ suggestions, search }: SuggestionListProps) {
  const { t } = useTranslation('ai');
  if (suggestions.length === 0) return null;
  return (
    <ul aria-label={t('suggestions.list')} className="grid gap-space-sm md:grid-cols-3">
      {suggestions.map((s, i) => {
        const display = suggestionDisplay(s.kind);
        return (
          <li key={i} className="flex flex-col gap-space-sm rounded-lg border border-hairline bg-surface-container-low p-space-md">
            <span className="flex w-fit items-center gap-1 rounded-full bg-secondary-fixed px-2 py-0.5 text-label-sm text-on-secondary-fixed">
              <Lightbulb className="size-3" aria-hidden="true" />
              {display.label}
            </span>
            <p className="font-headline text-headline-sm text-on-surface">{s.title}</p>
            <AiText text={s.rationale} className="text-on-surface-variant" />
            <Link
              to={{ pathname: display.link.to, search }}
              className="mt-auto flex min-h-10 pointer-coarse:min-h-11 w-fit items-center gap-1 text-label-md text-secondary hover:underline"
            >
              {display.link.label}
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
