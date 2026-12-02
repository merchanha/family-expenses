import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';

export function NotFoundPage() {
  const { t } = useTranslation();
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-space-md bg-surface p-margin text-center">
      <h1 className="text-headline-lg text-on-surface">{t('notFound.title')}</h1>
      <Button asChild>
        <Link to="/dashboard">{t('notFound.back')}</Link>
      </Button>
    </div>
  );
}
