import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useSession } from '@/lib/auth/session-context';
import { currentLanguage, localeFromLanguage, setAppLanguage, type AppLanguage } from '@/lib/i18n';
import { updateLocale } from '@/features/households/infrastructure/profile-api';

/**
 * Switch the UI language at once (no reload) and remember it on this browser. When signed in, also
 * save it to the account so it follows the person to other devices (PO #60); if that fails the
 * previous language comes back and the error is rethrown for the caller to show.
 */
export function useChangeLanguage() {
  const { state, updateSession } = useSession();
  const { i18n } = useTranslation();
  const save = useMutation({ mutationFn: updateLocale, onSuccess: updateSession });

  const change = async (language: AppLanguage) => {
    const previous = currentLanguage();
    await setAppLanguage(language);
    if (state.status !== 'authenticated') return;
    try {
      await save.mutateAsync({ locale: localeFromLanguage(language) });
    } catch (err) {
      await setAppLanguage(previous);
      throw err;
    }
  };

  // `i18n` subscription re-renders the caller when the language changes.
  void i18n;
  return { language: currentLanguage(), change, isPending: save.isPending };
}
