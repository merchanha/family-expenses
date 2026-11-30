import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormAlert } from '@/components/form-alert';
import { LanguageSwitcher } from '@/components/language-switcher';
import { useChangeLanguage } from '@/features/households/application/use-change-language';
import { SettingsSection } from '@/features/households/presentation/components/settings/settings-section';

/** Español / English, saved to the account (P7-007): each partner keeps their own language. */
export function LanguageSection() {
  const { t } = useTranslation('households');
  const { language, change, isPending } = useChangeLanguage();
  const [error, setError] = useState(false);

  return (
    <SettingsSection title={t('settings.language.title')} description={t('settings.language.description')}>
      <FormAlert message={error ? t('settings.language.saveError') : null} />
      <div>
        <LanguageSwitcher
          value={language}
          disabled={isPending}
          onChange={async (next) => {
            setError(false);
            try {
              await change(next);
            } catch {
              setError(true);
            }
          }}
        />
      </div>
    </SettingsSection>
  );
}
