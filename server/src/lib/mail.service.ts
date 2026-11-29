import nodemailer, { Transporter } from 'nodemailer';
import {
  MAIL_FROM,
  SMTP_HOST,
  SMTP_PASS,
  SMTP_PORT,
  SMTP_SECURE,
  SMTP_USER,
} from './secrets.js';

export interface Mail {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

/**
 * Everything the mailer has been asked to send in this process.
 *
 * Populated only when there is no SMTP host, which is how tests assert that a
 * password reset actually produced a mail without standing up a mail server.
 */
export const outbox: Array<Mail & { sentAt: Date }> = [];

let transporter: Transporter | null = null;
let warned = false;

function getTransport(): Transporter | null {
  if (!SMTP_HOST) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: SMTP_HOST,
      port: SMTP_PORT,
      secure: SMTP_SECURE,
      auth: SMTP_USER && SMTP_PASS ? { user: SMTP_USER, pass: SMTP_PASS } : undefined,
    });
  }
  return transporter;
}

/**
 * Send a mail, or log it when no transport is configured.
 *
 * Never throws. A failed notification must not roll back the action that
 * triggered it — an applicant's status change should still be saved if the
 * courtesy email bounces — so failures are logged and reported in the return
 * value for callers that care.
 */
export async function sendMail(mail: Mail): Promise<{ sent: boolean; reason?: string }> {
  const transport = getTransport();

  if (!transport) {
    outbox.push({ ...mail, sentAt: new Date() });
    if (!warned) {
      warned = true;
      console.warn(
        '[mail] SMTP_HOST is not set — emails are being logged, not sent. ' +
          'Password resets will not reach users until it is configured.'
      );
    }
    console.info(`[mail] (not sent) to=${mail.to} subject=${mail.subject}`);
    return { sent: false, reason: 'no-transport' };
  }

  try {
    await transport.sendMail({
      from: MAIL_FROM,
      to: mail.to,
      subject: mail.subject,
      text: mail.text,
      html: mail.html,
    });
    return { sent: true };
  } catch (error) {
    console.error('[mail] send failed', { to: mail.to, subject: mail.subject, error });
    return { sent: false, reason: 'send-failed' };
  }
}

/** Minimal shared shell so the messages do not look like spam. */
function layout(title: string, body: string, footer?: string): string {
  return `<!doctype html><html><body style="margin:0;padding:24px;background:#f6f7f9;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#111">
  <div style="max-width:520px;margin:0 auto;background:#fff;border-radius:12px;padding:32px;border:1px solid #e5e7eb">
    <h1 style="margin:0 0 16px;font-size:20px">${title}</h1>
    ${body}
    <hr style="border:none;border-top:1px solid #e5e7eb;margin:28px 0 16px">
    <p style="margin:0;font-size:12px;color:#6b7280">${footer ?? 'Sent by HRim.'}</p>
  </div>
</body></html>`;
}

export function passwordResetMail(to: string, name: string, link: string, minutes: number): Mail {
  const text =
    `Hello ${name},\n\n` +
    `A password reset was requested for your HRim account.\n\n` +
    `${link}\n\n` +
    `The link expires in ${minutes} minutes and can be used once. ` +
    `If you did not request this, you can ignore this email — your password will not change.`;

  return {
    to,
    subject: 'Reset your HRim password',
    text,
    html: layout(
      'Reset your password',
      `<p style="margin:0 0 20px;line-height:1.6">Hello ${name}, a password reset was requested for your HRim account.</p>
       <p style="margin:0 0 24px"><a href="${link}" style="display:inline-block;background:#111;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px">Choose a new password</a></p>
       <p style="margin:0;font-size:13px;color:#6b7280;line-height:1.6">The link expires in ${minutes} minutes and can be used once. If you did not request this, ignore this email — your password will not change.</p>`
    ),
  };
}

export function applicantStatusMail(
  to: string,
  applicantName: string,
  jobTitle: string,
  companyName: string,
  status: string,
  interviewAt?: Date | null
): Mail | null {
  // Only the decisions an applicant should hear about. REVIEWED is internal
  // triage and PENDING is the initial state, so neither produces a mail.
  const copy: Record<string, { subject: string; body: string }> = {
    INTERVIEWED: {
      subject: `Interview invitation — ${jobTitle} at ${companyName}`,
      body: interviewAt
        ? `We would like to invite you to interview for ${jobTitle}. The interview is scheduled for ${interviewAt.toUTCString()}.`
        : `We would like to invite you to interview for ${jobTitle}. We will be in touch shortly to arrange a time.`,
    },
    REJECTED: {
      subject: `Your application for ${jobTitle}`,
      body: `Thank you for your interest in ${jobTitle} at ${companyName}. On this occasion we have decided to move forward with other candidates. We wish you the best with your search.`,
    },
    HIRED: {
      subject: `Offer — ${jobTitle} at ${companyName}`,
      body: `We are delighted to offer you the ${jobTitle} role at ${companyName}. Someone from the team will contact you with the details.`,
    },
  };

  const c = copy[status];
  if (!c) return null;

  return {
    to,
    subject: c.subject,
    text: `Hello ${applicantName},\n\n${c.body}\n\n— ${companyName}`,
    html: layout(
      c.subject,
      `<p style="margin:0 0 12px;line-height:1.6">Hello ${applicantName},</p>
       <p style="margin:0;line-height:1.6">${c.body}</p>`,
      `Sent by ${companyName} via HRim.`
    ),
  };
}

export function applicationReceivedMail(
  to: string,
  applicantName: string,
  jobTitle: string,
  companyName: string
): Mail {
  const body = `Thank you for applying for ${jobTitle} at ${companyName}. We have received your application and will be in touch.`;
  return {
    to,
    subject: `Application received — ${jobTitle}`,
    text: `Hello ${applicantName},\n\n${body}\n\n— ${companyName}`,
    html: layout(
      'Application received',
      `<p style="margin:0 0 12px;line-height:1.6">Hello ${applicantName},</p><p style="margin:0;line-height:1.6">${body}</p>`,
      `Sent by ${companyName} via HRim.`
    ),
  };
}

export function leaveDecisionMail(
  to: string,
  employeeName: string,
  status: string,
  startDate: string,
  endDate: string,
  note?: string | null
): Mail {
  const verb = status === 'APPROVED' ? 'approved' : 'declined';
  const body = `Your leave request for ${startDate} to ${endDate} has been ${verb}.${note ? ` Note: ${note}` : ''}`;
  return {
    to,
    subject: `Leave request ${verb}`,
    text: `Hello ${employeeName},\n\n${body}`,
    html: layout(
      `Leave request ${verb}`,
      `<p style="margin:0 0 12px;line-height:1.6">Hello ${employeeName},</p><p style="margin:0;line-height:1.6">${body}</p>`
    ),
  };
}

export function upgradeRequestMail(
  to: string,
  companyName: string,
  contactEmail: string,
  contactPhone: string | null,
  message: string | null
): Mail {
  const text =
    `${companyName} has requested an upgrade.\n\n` +
    `Contact: ${contactEmail}${contactPhone ? ` / ${contactPhone}` : ''}\n` +
    (message ? `\nMessage:\n${message}\n` : '');
  return {
    to,
    subject: `Upgrade request — ${companyName}`,
    text,
    html: layout(
      `Upgrade request — ${companyName}`,
      `<p style="margin:0 0 8px"><strong>Contact:</strong> ${contactEmail}${contactPhone ? ` / ${contactPhone}` : ''}</p>
       ${message ? `<p style="margin:12px 0 0;line-height:1.6">${message}</p>` : ''}`
    ),
  };
}
