import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Trans, useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, Users } from 'lucide-react';
import {
  ApiErrorCode,
  emailSchema,
  householdNameSchema,
  PASSWORD_MIN_LENGTH,
  registerSchema,
  z,
} from '@tandem/shared';
import { FormAlert } from '@/components/form-alert';
import { FormField } from '@/components/form-field';
import { PasswordInput } from '@/components/password-input';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ApiError } from '@/lib/api';
import { applyServerErrors } from '@/lib/form-errors';
import { localizedZodResolver } from '@/lib/form-resolver';
import { currentLanguage, localeFromLanguage } from '@/lib/i18n';
import { useCreateAccount } from '@/features/auth/application/use-create-account';
import { useInvitePreview } from '@/features/households';
import { AuthCard } from '@/features/auth/presentation/components/auth-card';

// Form-only fields extend the shared register schema (apps/web/CLAUDE.md §10).
const optionalEmail = z.union([z.literal(''), emailSchema]);

const createSpaceSchema = registerSchema
  .extend({ householdName: householdNameSchema, partnerEmail: optionalEmail })
  .refine((v) => !v.partnerEmail || v.partnerEmail !== v.email, {
    path: ['partnerEmail'],
    message: 'validation:custom.partnerEmailIsYours',
  });

const joinSpaceSchema = registerSchema.extend({ householdName: z.string(), partnerEmail: z.string() });

type CreateAccountForm = z.input<typeof createSpaceSchema>;
const FIELDS = ['name', 'email', 'password', 'householdName', 'partnerEmail'] as const;

export function CreateAccountPage() {
  const [params] = useSearchParams();
  const inviteToken = params.get('invite');
  const invite = useInvitePreview(inviteToken);
  const joining = !!inviteToken;

  const createAccount = useCreateAccount();
  const { t } = useTranslation(['auth', 'common']);
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<CreateAccountForm>({
    resolver: localizedZodResolver(joining ? joinSpaceSchema : createSpaceSchema),
    defaultValues: { name: '', email: '', password: '', householdName: '', partnerEmail: '' },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      await createAccount.mutateAsync({
        name: values.name,
        email: values.email,
        password: values.password,
        // The language chosen on the sign-in pages carries into the account (PO #60).
        locale: localeFromLanguage(currentLanguage()),
        ...(joining
          ? { inviteToken: inviteToken! }
          : { householdName: values.householdName, partnerEmail: values.partnerEmail || undefined }),
      });
    } catch (err) {
      if (err instanceof ApiError && (err.status === 409 || err.code === ApiErrorCode.EMAIL_TAKEN)) {
        form.setError('email', { type: 'server', message: t('createAccount.emailTaken') });
        return;
      }
      setFormError(
        applyServerErrors(err, form.setError, FIELDS, { 429: t('createAccount.tooMany') }),
      );
    }
  });

  const pending = isSubmitting || createAccount.isPending;
  const search = params.toString() ? `?${params.toString()}` : '';

  return (
    <AuthCard
      showTabs
      eyebrow={joining ? t('createAccount.eyebrowJoin') : t('createAccount.eyebrowSetup')}
      title={joining ? t('createAccount.titleJoin') : t('createAccount.titleCreate')}
      description={t('createAccount.description')}
      footer={
        <>
          {t('createAccount.haveAccount')}{' '}
          <Link to={`/sign-in${search}`} className="font-medium text-secondary hover:underline">
            {t('createAccount.signIn')}
          </Link>
        </>
      }
    >
      {joining && invite.data && (
        <div className="flex items-center gap-space-sm rounded-base bg-partner-2-container px-space-md py-space-sm text-body-sm text-on-partner-2-container">
          <Users className="size-4 shrink-0" aria-hidden="true" />
          <span>
            <Trans
              t={t}
              i18nKey="createAccount.invitedBy"
              values={{ name: invite.data.invitedByName, household: invite.data.householdName }}
              components={{ strong: <strong /> }}
            />
          </span>
        </div>
      )}
      {joining && invite.isError && (
        <FormAlert message={t('createAccount.inviteInvalid')} />
      )}

      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-space-md">
        <FormAlert message={formError} />
        <FormField label={t('createAccount.fullName')} error={errors.name?.message}>
          <Input autoComplete="name" placeholder={t('createAccount.fullNamePlaceholder')} {...form.register('name')} />
        </FormField>
        <FormField
          label={t('createAccount.email')}
          error={errors.email?.message}
          hint={joining && invite.data ? t('createAccount.useInvitedEmail', { email: invite.data.email }) : undefined}
          aside={<span className="text-label-sm text-on-surface-variant">{t('createAccount.emailAside')}</span>}
        >
          <Input type="email" autoComplete="email" placeholder={t('common:emailPlaceholder')} {...form.register('email')} />
        </FormField>
        <FormField
          label={t('createAccount.password')}
          error={errors.password?.message}
          hint={t('createAccount.passwordHint', { min: PASSWORD_MIN_LENGTH })}
        >
          <PasswordInput autoComplete="new-password" placeholder={t('createAccount.passwordPlaceholder')} {...form.register('password')} />
        </FormField>

        {!joining && (
          <>
            <FormField
              label={t('createAccount.householdName')}
              error={errors.householdName?.message}
              hint={t('createAccount.householdNameHint')}
            >
              <Input placeholder={t('createAccount.householdNamePlaceholder')} {...form.register('householdName')} />
            </FormField>
            <div className="flex flex-col gap-space-sm rounded-base bg-surface-container-low p-space-md">
              <div className="flex items-center justify-between">
                <span className="text-label-md text-on-surface">{t('createAccount.invitePartner')}</span>
                <span className="rounded-full bg-surface-container px-2 py-0.5 text-label-sm text-on-surface-variant uppercase">
                  {t('createAccount.optional')}
                </span>
              </div>
              <FormField
                label={t('createAccount.partnerEmail')}
                error={errors.partnerEmail?.message}
                hint={t('createAccount.partnerEmailHint')}
              >
                <Input
                  type="email"
                  autoComplete="off"
                  placeholder={t('common:partnerEmailPlaceholder')}
                  className="bg-surface-container-lowest"
                  {...form.register('partnerEmail')}
                />
              </FormField>
            </div>
          </>
        )}

        <Button type="submit" size="lg" className="mt-space-sm h-12 text-label-md" disabled={pending}>
          {pending ? t('createAccount.submitting') : joining ? t('createAccount.submitJoin') : t('createAccount.submit')}
          {!pending && <ArrowRight aria-hidden="true" />}
        </Button>
      </form>
    </AuthCard>
  );
}
