import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Trans, useTranslation } from 'react-i18next';
import { ApiErrorCode, createInviteSchema, type CreateInviteInput, type CurrentHouseholdResponse } from '@tandem/shared';
import { Copy, Mail } from 'lucide-react';
import { FormAlert } from '@/components/form-alert';
import { FormField } from '@/components/form-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ApiError } from '@/lib/api';
import { applyServerErrors } from '@/lib/form-errors';
import { localizedZodResolver } from '@/lib/form-resolver';
import { formatCalendarDate } from '@/lib/month';
import { useCreateInvite } from '@/features/households/application/use-create-invite';
import { useRevokeInvite } from '@/features/households/application/use-revoke-invite';
import { memberLabel, partnerSlotLabel } from '@/features/households/domain/member-display';
import { PartnerAvatar } from '@/features/households/presentation/components/partner-avatar';
import { SettingsSection } from '@/features/households/presentation/components/settings/settings-section';

function InviteForm({ hasPending }: { hasPending: boolean }) {
  const invite = useCreateInvite();
  const { t } = useTranslation(['households', 'common']);
  const [formError, setFormError] = useState<string | null>(null);
  const [inviteUrl, setInviteUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const form = useForm<CreateInviteInput>({ resolver: localizedZodResolver(createInviteSchema), defaultValues: { email: '' } });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    setInviteUrl(null);
    try {
      const res = await invite.mutateAsync(values);
      setInviteUrl(res.inviteUrl);
      form.reset();
    } catch (err) {
      if (err instanceof ApiError && err.code === ApiErrorCode.CANNOT_INVITE_SELF) {
        form.setError('email', { type: 'server', message: t('settings.members.cannotInviteSelf') });
        return;
      }
      if (err instanceof ApiError && err.code === ApiErrorCode.OWNER_ONLY) {
        setFormError(t('settings.members.ownerOnly'));
        return;
      }
      setFormError(applyServerErrors(err, form.setError, ['email']));
    }
  });

  const copy = async () => {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-space-md border-t border-hairline pt-space-md">
      <FormAlert message={formError} />
      {inviteUrl && (
        <div className="flex flex-col gap-space-sm">
          <FormAlert tone="success" message={t('settings.members.sent')} />
          <div className="flex gap-space-sm">
            <Input readOnly value={inviteUrl} aria-label={t('settings.members.inviteLink')} onFocus={(e) => e.currentTarget.select()} />
            <Button type="button" variant="secondary" className="h-11" onClick={copy}>
              <Copy aria-hidden="true" />
              {copied ? t('settings.members.copied') : t('settings.members.copy')}
            </Button>
          </div>
        </div>
      )}
      <FormField
        label={t('settings.members.partnerEmail')}
        error={errors.email?.message}
        hint={hasPending ? t('settings.members.replaceHint') : t('settings.members.inviteHint')}
      >
        <Input type="email" autoComplete="off" placeholder={t('common:partnerEmailPlaceholder')} {...form.register('email')} />
      </FormField>
      <div>
        <Button type="submit" disabled={invite.isPending}>
          <Mail aria-hidden="true" />
          {invite.isPending ? t('settings.members.sending') : hasPending ? t('settings.members.sendNew') : t('settings.members.invite')}
        </Button>
      </div>
    </form>
  );
}

export function MembersSection({ data }: { data: CurrentHouseholdResponse }) {
  const { members, invites, me } = data;
  const pending = invites[0];
  const isFull = members.length >= 2;
  const isOwner = me.role === 'OWNER';
  const revoke = useRevokeInvite();
  const { t } = useTranslation(['households', 'common']);
  const [revokeError, setRevokeError] = useState<string | null>(null);

  return (
    <SettingsSection title={t('settings.members.title')} description={t('settings.members.description')}>
      <ul className="flex flex-col gap-space-sm">
        {members.map((m) => (
          <li key={m.id} className="flex min-w-0 items-center gap-space-md">
            <PartnerAvatar member={m} className="size-10" />
            <div className="flex min-w-0 flex-col">
              <span title={memberLabel(m)} className="truncate text-label-md text-on-surface">
                {memberLabel(m)}
                {m.userId === me.userId && <span className="text-on-surface-variant">{t('you')}</span>}
              </span>
              <span title={m.email} className="truncate text-body-sm text-on-surface-variant">
                {partnerSlotLabel(m.partnerSlot)} · {m.email}
              </span>
            </div>
          </li>
        ))}
      </ul>
      {!isFull && pending && (
        <div className="flex flex-wrap items-center justify-between gap-space-sm rounded-base bg-surface-container-low px-space-md py-space-sm">
          <p className="text-body-sm text-on-surface-variant">
            <Trans
              t={t}
              i18nKey="settings.members.pending"
              // The expiry instant shown as a calendar date in the active language.
              values={{ email: pending.email, date: formatCalendarDate(pending.expiresAt.slice(0, 10)) }}
              components={{ strong: <span className="font-medium text-on-surface" /> }}
            />
          </p>
          {isOwner && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={revoke.isPending}
              onClick={async () => {
                setRevokeError(null);
                try {
                  await revoke.mutateAsync(pending.id);
                } catch {
                  setRevokeError(t('settings.members.cancelError'));
                }
              }}
            >
              {revoke.isPending ? t('settings.members.cancelling') : t('settings.members.cancel')}
            </Button>
          )}
        </div>
      )}
      <FormAlert message={revokeError} />
      {!isFull && isOwner && <InviteForm hasPending={!!pending} />}
      {!isFull && !isOwner && (
        <p className="text-body-sm text-on-surface-variant">{t('settings.members.ownerOnly')}</p>
      )}
    </SettingsSection>
  );
}
