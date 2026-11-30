import { useTranslation } from 'react-i18next';
import { APP_LANGUAGES, type AppLanguage } from '@/lib/i18n';
import { cn } from '@/lib/utils';

interface LanguageSwitcherProps {
  value: AppLanguage;
  onChange(language: AppLanguage): void;
  disabled?: boolean;
  className?: string;
}

/** Español | English segmented control. Option names stay in their own language. */
export function LanguageSwitcher({ value, onChange, disabled, className }: LanguageSwitcherProps) {
  const { t } = useTranslation();
  return (
    <div role="group" aria-label={t('language.label')} className={cn('inline-flex items-center rounded-base bg-surface-container p-0.5', className)}>
      {APP_LANGUAGES.map((language) => (
        <button
          key={language}
          type="button"
          lang={language}
          aria-pressed={language === value}
          disabled={disabled}
          onClick={() => language !== value && onChange(language)}
          className={cn(
            'flex min-h-8 items-center rounded-[6px] px-space-md py-1 text-label-sm pointer-coarse:min-h-10 disabled:opacity-60',
            language === value ? 'bg-surface-container-lowest text-on-surface shadow-sm' : 'text-on-surface-variant hover:text-on-surface',
          )}
        >
          {t(`language.${language}`)}
        </button>
      ))}
    </div>
  );
}
