import type { Locale } from '@tandem/shared';

/**
 * Outbound email port (Decision #2, settled in P9: Google Apps Script relay).
 * Dev and tests use ConsoleMailService; production uses AppsScriptMailService.
 * Implementations must never throw: an email failure never blocks the user flow.
 */
export interface PasswordResetMail {
  to: string;
  /** P7: the recipient's language. */
  locale: Locale;
  name: string;
  link: string;
}

export interface HouseholdInviteMail {
  to: string;
  /** P7: the invitee's language if known, else the inviter's. */
  locale: Locale;
  inviterName: string;
  householdName: string;
  link: string;
}

export abstract class MailService {
  abstract sendPasswordReset(mail: PasswordResetMail): Promise<void>;
  abstract sendHouseholdInvite(mail: HouseholdInviteMail): Promise<void>;
}
