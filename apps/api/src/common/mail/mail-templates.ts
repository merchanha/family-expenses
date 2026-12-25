import type { Locale } from '@tandem/shared';
import type { HouseholdInviteMail, PasswordResetMail } from './mail.service';

/** A ready-to-send email. Plain text is the fallback for clients that don't render HTML. */
export interface RenderedMail {
  subject: string;
  html: string;
  text: string;
}

const BRAND = 'Tandem Finance';

/** Header-safe subject: user-supplied names can't inject line breaks. */
const oneLine = (value: string): string => value.replace(/[\r\n\t]+/g, ' ').trim();

const escapeHtml = (value: string): string =>
  value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);

function layout(paragraphs: string[], link: string, cta: string, footer: string): string {
  const body = paragraphs.map((p) => `<p style="margin:0 0 16px">${p}</p>`).join('');
  return (
    `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#1f2937;max-width:520px">` +
    `<p style="margin:0 0 24px;font-weight:bold;font-size:18px">${BRAND}</p>${body}` +
    `<p style="margin:24px 0"><a href="${escapeHtml(link)}" style="background:#0f766e;color:#ffffff;padding:12px 20px;border-radius:8px;text-decoration:none;display:inline-block">${cta}</a></p>` +
    `<p style="margin:0 0 16px;font-size:13px;color:#6b7280">${footer}<br><a href="${escapeHtml(link)}" style="color:#0f766e;word-break:break-all">${escapeHtml(link)}</a></p>` +
    `</div>`
  );
}

const RESET_COPY: Record<Locale, { subject: string; hi: (n: string) => string; body: (min: number) => string; cta: string; ignore: string; footer: string }> = {
  ES: {
    subject: `Restablecé tu contraseña de ${BRAND}`,
    hi: (n) => `Hola ${n}:`,
    body: (min) => `Recibimos un pedido para restablecer tu contraseña. El enlace vence en ${min} minutos y se puede usar una sola vez.`,
    cta: 'Restablecer contraseña',
    ignore: 'Si no lo pediste, ignorá este email: tu contraseña no cambia.',
    footer: 'Si el botón no funciona, copiá este enlace en el navegador:',
  },
  EN: {
    subject: `Reset your ${BRAND} password`,
    hi: (n) => `Hi ${n},`,
    body: (min) => `We received a request to reset your password. The link expires in ${min} minutes and works only once.`,
    cta: 'Reset password',
    ignore: "If you didn't ask for this, ignore this email: your password stays the same.",
    footer: "If the button doesn't work, paste this link into your browser:",
  },
};

const INVITE_COPY: Record<Locale, { subject: (inviter: string) => string; body: (inviter: string, household: string) => string; days: (d: number) => string; cta: string; ignore: string; footer: string }> = {
  ES: {
    subject: (inviter) => `${inviter} te invitó a ${BRAND}`,
    body: (inviter, household) => `${inviter} te invitó a su Espacio compartido "${household}" para llevar juntos las finanzas del hogar.`,
    days: (d) => `La invitación vence en ${d} días.`,
    cta: 'Aceptar invitación',
    ignore: 'Si no esperabas esta invitación, ignorá este email.',
    footer: 'Si el botón no funciona, copiá este enlace en el navegador:',
  },
  EN: {
    subject: (inviter) => `${inviter} invited you to ${BRAND}`,
    body: (inviter, household) => `${inviter} invited you to their Shared Space "${household}" to run your household finances together.`,
    days: (d) => `The invite expires in ${d} days.`,
    cta: 'Accept invite',
    ignore: "If you weren't expecting this invite, ignore this email.",
    footer: "If the button doesn't work, paste this link into your browser:",
  },
};

export function renderPasswordResetMail(mail: PasswordResetMail, ttlMinutes: number): RenderedMail {
  const c = RESET_COPY[mail.locale] ?? RESET_COPY.ES;
  return {
    subject: oneLine(c.subject),
    html: layout([escapeHtml(c.hi(mail.name)), escapeHtml(c.body(ttlMinutes)), escapeHtml(c.ignore)], mail.link, escapeHtml(c.cta), escapeHtml(c.footer)),
    text: [c.hi(mail.name), '', c.body(ttlMinutes), '', `${c.cta}: ${mail.link}`, '', c.ignore, '', `— ${BRAND}`].join('\n'),
  };
}

export function renderHouseholdInviteMail(mail: HouseholdInviteMail, ttlDays: number): RenderedMail {
  const c = INVITE_COPY[mail.locale] ?? INVITE_COPY.ES;
  const body = c.body(mail.inviterName, mail.householdName);
  return {
    subject: oneLine(c.subject(mail.inviterName)),
    html: layout([escapeHtml(body), escapeHtml(c.days(ttlDays)), escapeHtml(c.ignore)], mail.link, escapeHtml(c.cta), escapeHtml(c.footer)),
    text: [body, c.days(ttlDays), '', `${c.cta}: ${mail.link}`, '', c.ignore, '', `— ${BRAND}`].join('\n'),
  };
}
