import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { displayNameSchema, updateProfileSchema, z, type HouseholdMember, type UpdateProfileInput } from '@tandem/shared';
import { FormAlert } from '@/components/form-alert';
import { FormField } from '@/components/form-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuthenticatedSession } from '@/lib/auth/session-context';
import { applyServerErrors } from '@/lib/form-errors';
import { localizedZodResolver } from '@/lib/form-resolver';
import { useUpdateMyMember } from '@/features/households/application/use-update-my-member';
import { useUpdateProfile } from '@/features/households/application/use-update-profile';
import { SettingsSection } from '@/features/households/presentation/components/settings/settings-section';

function NameForm() {
  const { user } = useAuthenticatedSession();
  const update = useUpdateProfile();
  const { t } = useTranslation(['households', 'common']);
  const [message, setMessage] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);
  const form = useForm<UpdateProfileInput>({ resolver: localizedZodResolver(updateProfileSchema), values: { name: user.name } });
  const { errors, isDirty } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setMessage(null);
    try {
      await update.mutateAsync(values);
      setMessage({ tone: 'success', text: t('settings.profile.saved') });
    } catch (err) {
      const text = applyServerErrors(err, form.setError, ['name']);
      if (text) setMessage({ tone: 'error', text });
    }
  });

  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-space-md">
      {message && <FormAlert tone={message.tone} message={message.text} />}
      <FormField label={t('settings.profile.fullName')} error={errors.name?.message}>
        <Input autoComplete="name" {...form.register('name')} />
      </FormField>
      <FormField label={t('settings.profile.email')} hint={t('settings.profile.emailHint')}>
        <Input type="email" value={user.email} readOnly disabled />
      </FormField>
      <div>
        <Button type="submit" disabled={!isDirty || update.isPending}>
          {update.isPending ? t('common:actions.saving') : t('settings.profile.save')}
        </Button>
      </div>
    </form>
  );
}

const displayNameFormSchema = z.object({ displayName: z.union([z.literal(''), displayNameSchema]) });
type DisplayNameForm = z.infer<typeof displayNameFormSchema>;

function DisplayNameForm({ member }: { member: HouseholdMember }) {
  const update = useUpdateMyMember();
  const { t } = useTranslation(['households', 'common']);
  const [message, setMessage] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);
  const form = useForm<DisplayNameForm>({
    resolver: localizedZodResolver(displayNameFormSchema),
    values: { displayName: member.displayName ?? '' },
  });
  const { errors, isDirty } = form.formState;

  const onSubmit = form.handleSubmit(async ({ displayName }) => {
    setMessage(null);
    try {
      await update.mutateAsync({ displayName: displayName.trim() || null });
      setMessage({ tone: 'success', text: t('settings.profile.displayNameSaved') });
    } catch (err) {
      const text = applyServerErrors(err, form.setError, ['displayName']);
      if (text) setMessage({ tone: 'error', text });
    }
  });

  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-space-md border-t border-hairline pt-space-md">
      {message && <FormAlert tone={message.tone} message={message.text} />}
      <FormField
        label={t('settings.profile.displayName')}
        error={errors.displayName?.message}
        hint={t('settings.profile.displayNameHint')}
      >
        <Input placeholder={member.name} {...form.register('displayName')} />
      </FormField>
      <div>
        <Button type="submit" variant="secondary" disabled={!isDirty || update.isPending}>
          {update.isPending ? t('common:actions.saving') : t('settings.profile.saveDisplayName')}
        </Button>
      </div>
    </form>
  );
}

export function ProfileSection({ me }: { me: HouseholdMember | undefined }) {
  const { t } = useTranslation(['households', 'common']);
  return (
    <SettingsSection title={t('settings.profile.title')} description={t('settings.profile.description')}>
      <NameForm />
      {me && <DisplayNameForm member={me} />}
    </SettingsSection>
  );
}
