import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, Mail } from 'lucide-react';
import { ApiErrorCode, loginSchema, type LoginInput } from '@tandem/shared';
import { FormAlert } from '@/components/form-alert';
import { FormField } from '@/components/form-field';
import { PasswordInput } from '@/components/password-input';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ApiError } from '@/lib/api';
import { applyServerErrors } from '@/lib/form-errors';
import { localizedZodResolver } from '@/lib/form-resolver';
import { useSignIn } from '@/features/auth/application/use-sign-in';
import { AuthCard } from '@/features/auth/presentation/components/auth-card';

export function SignInPage() {
  const [params] = useSearchParams();
  const signIn = useSignIn();
  const { t } = useTranslation(['auth', 'common']);
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<LoginInput>({ resolver: localizedZodResolver(loginSchema), defaultValues: { email: '', password: '' } });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      await signIn.mutateAsync(values);
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.code === ApiErrorCode.INVALID_CREDENTIALS)) {
        setFormError(t('signIn.invalidCredentials'));
        form.resetField('password');
        return;
      }
      setFormError(
        applyServerErrors(err, form.setError, ['email', 'password'], {
          429: t('signIn.tooMany'),
        }),
      );
    }
  });

  const search = params.toString() ? `?${params.toString()}` : '';
  const pending = isSubmitting || signIn.isPending;

  return (
    <AuthCard
      showTabs
      title={t('signIn.title')}
      description={t('signIn.description')}
      footer={
        <>
          {t('signIn.noPartnerYet')}{' '}
          <Link to={`/create-account${search}`} className="font-medium text-secondary hover:underline">
            {t('signIn.createSpace')}
          </Link>
          .
        </>
      }
    >
      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-space-md">
        <FormAlert message={formError} />
        <FormField label={t('signIn.email')} error={errors.email?.message}>
          <Input type="email" autoComplete="email" placeholder={t('common:emailPlaceholder')} {...form.register('email')} />
        </FormField>
        <FormField
          label={t('signIn.password')}
          error={errors.password?.message}
          aside={
            <Link to="/reset-password" className="inline-flex items-center text-label-sm text-secondary hover:underline pointer-coarse:-my-3 pointer-coarse:min-h-11">
              {t('signIn.forgot')}
            </Link>
          }
        >
          <PasswordInput autoComplete="current-password" placeholder={t('signIn.passwordPlaceholder')} {...form.register('password')} />
        </FormField>
        <Button type="submit" size="lg" className="mt-space-sm h-12 text-label-md" disabled={pending}>
          {pending ? t('signIn.submitting') : t('signIn.submit')}
          {!pending && <ArrowRight aria-hidden="true" />}
        </Button>
      </form>
      <p className="flex items-center justify-center gap-1.5 text-body-sm text-on-surface-variant">
        <Mail className="size-4" aria-hidden="true" />
        {t('signIn.ownEmail')}
      </p>
    </AuthCard>
  );
}
