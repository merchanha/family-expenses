import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { ApiErrorCode, forgotPasswordSchema, PASSWORD_MIN_LENGTH, passwordSchema, z, type ForgotPasswordInput } from '@tandem/shared';
import { FormAlert } from '@/components/form-alert';
import { FormField } from '@/components/form-field';
import { PasswordInput } from '@/components/password-input';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ApiError } from '@/lib/api';
import { applyServerErrors } from '@/lib/form-errors';
import { localizedZodResolver } from '@/lib/form-resolver';
import { useRequestPasswordReset } from '@/features/auth/application/use-request-password-reset';
import { useResetPassword } from '@/features/auth/application/use-reset-password';
import { AuthCard } from '@/features/auth/presentation/components/auth-card';

function BackToSignIn() {
  const { t } = useTranslation(['auth', 'common']);
  return (
    <Link to="/sign-in" className="inline-flex items-center gap-1.5 text-label-md pointer-coarse:min-h-11 text-on-surface-variant hover:text-on-surface">
      <ArrowLeft className="size-4" aria-hidden="true" />
      {t('reset.back')}
    </Link>
  );
}

function RequestResetForm() {
  const request = useRequestPasswordReset();
  const { t } = useTranslation(['auth', 'common']);
  const [formError, setFormError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const form = useForm<ForgotPasswordInput>({ resolver: localizedZodResolver(forgotPasswordSchema), defaultValues: { email: '' } });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      // The API's neutral confirmation is the same for any email; show our own translated copy.
      await request.mutateAsync(values);
      setSent(true);
    } catch (err) {
      setFormError(applyServerErrors(err, form.setError, ['email'], { 429: t('reset.tooMany') }));
    }
  });

  return (
    <AuthCard
      eyebrow={t('reset.eyebrow')}
      title={t('reset.requestTitle')}
      description={t('reset.requestDescription')}
    >
      {sent ? (
        <FormAlert tone="success" message={t('reset.sent')} />
      ) : (
        <form noValidate onSubmit={onSubmit} className="flex flex-col gap-space-md">
          <FormAlert message={formError} />
          <FormField label={t('reset.email')} error={errors.email?.message}>
            <Input type="email" autoComplete="email" placeholder={t('common:emailPlaceholder')} {...form.register('email')} />
          </FormField>
          <Button type="submit" size="lg" className="h-12 text-label-md" disabled={isSubmitting || request.isPending}>
            {request.isPending ? t('reset.sending') : t('reset.send')}
            {!request.isPending && <ArrowRight aria-hidden="true" />}
          </Button>
        </form>
      )}
      <BackToSignIn />
    </AuthCard>
  );
}

const newPasswordSchema = z
  .object({ password: passwordSchema, confirmPassword: z.string() })
  .refine((v) => v.password === v.confirmPassword, { path: ['confirmPassword'], message: 'validation:custom.passwordsMismatch' });
type NewPasswordForm = z.infer<typeof newPasswordSchema>;

function ChooseNewPasswordForm({ token }: { token: string }) {
  const reset = useResetPassword();
  const { t } = useTranslation(['auth', 'common']);
  const [formError, setFormError] = useState<string | null>(null);
  const [invalidLink, setInvalidLink] = useState(false);
  const form = useForm<NewPasswordForm>({
    resolver: localizedZodResolver(newPasswordSchema),
    defaultValues: { password: '', confirmPassword: '' },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async ({ password }) => {
    setFormError(null);
    try {
      await reset.mutateAsync({ token, password });
    } catch (err) {
      if (err instanceof ApiError && err.code === ApiErrorCode.INVALID_RESET_TOKEN) {
        setInvalidLink(true);
        return;
      }
      setFormError(applyServerErrors(err, form.setError, ['password'], { 429: t('reset.tooMany') }));
    }
  });

  if (reset.isSuccess) {
    return (
      <AuthCard title={t('reset.doneTitle')} description={t('reset.doneDescription')}>
        <Button asChild size="lg" className="h-12 text-label-md">
          <Link to="/sign-in">
            {t('reset.signIn')} <ArrowRight aria-hidden="true" />
          </Link>
        </Button>
      </AuthCard>
    );
  }

  return (
    <AuthCard eyebrow={t('reset.eyebrow')} title={t('reset.chooseTitle')} description={t('reset.chooseDescription')}>
      {invalidLink ? (
        <div className="flex flex-col gap-space-md">
          <FormAlert message={t('reset.invalidLink')} />
          <Button asChild variant="secondary" size="lg">
            <Link to="/reset-password">{t('reset.requestNew')}</Link>
          </Button>
        </div>
      ) : (
        <form noValidate onSubmit={onSubmit} className="flex flex-col gap-space-md">
          <FormAlert message={formError} />
          <FormField
            label={t('reset.newPassword')}
            error={errors.password?.message}
            hint={t('reset.passwordHint', { min: PASSWORD_MIN_LENGTH })}
          >
            <PasswordInput autoComplete="new-password" {...form.register('password')} />
          </FormField>
          <FormField label={t('reset.confirmPassword')} error={errors.confirmPassword?.message}>
            <PasswordInput autoComplete="new-password" {...form.register('confirmPassword')} />
          </FormField>
          <Button type="submit" size="lg" className="h-12 text-label-md" disabled={isSubmitting || reset.isPending}>
            {reset.isPending ? t('reset.saving') : t('reset.submit')}
          </Button>
        </form>
      )}
      <BackToSignIn />
    </AuthCard>
  );
}

/** /reset-password (request a link) and /reset-password?token=… (choose a new password). */
export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token');
  return token ? <ChooseNewPasswordForm token={token} /> : <RequestResetForm />;
}
