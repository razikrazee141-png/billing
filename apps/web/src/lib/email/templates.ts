export type AuthEmailActionType =
  | 'signup'
  | 'recovery'
  | 'invite'
  | 'magiclink'
  | 'email_change'
  | 'reauthentication';

export interface AuthEmailTemplateInput {
  actionType: string;
  recipientEmail: string;
  fullName?: string | null;
  token?: string;
  confirmationUrl?: string;
  newEmail?: string | null;
}

export interface RenderedEmailContent {
  subject: string;
  html: string;
  text: string;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildSupabaseVerifyUrl(params: {
  supabaseUrl: string;
  tokenHash: string;
  type: string;
  redirectTo?: string;
}): string {
  const base = params.supabaseUrl.replace(/\/+$/, '');
  const query = new URLSearchParams({
    token: params.tokenHash,
    type: params.type,
  });
  if (params.redirectTo) {
    query.set('redirect_to', params.redirectTo);
  }
  return `${base}/auth/v1/verify?${query.toString()}`;
}

export function buildAuthEmailContent(input: AuthEmailTemplateInput): RenderedEmailContent {
  const greetingName = input.fullName?.trim()
    ? escapeHtml(input.fullName.trim())
    : 'Business Owner';

  let subject = 'Verify your email — Techmithra GST Billing';
  let headline = 'Verify your email address';
  let bodyCopy =
    'Welcome to Techmithra GST Billing. Please verify your email address to activate your account and complete your business onboarding.';
  let ctaLabel = 'Verify Email Address';

  switch (input.actionType) {
    case 'recovery':
      subject = 'Reset your password — Techmithra GST Billing';
      headline = 'Reset your password';
      bodyCopy =
        'We received a request to reset the password for your Techmithra GST Billing account. Click below to choose a new password.';
      ctaLabel = 'Reset Password';
      break;
    case 'invite':
      subject = 'You have been invited to Techmithra GST Billing';
      headline = 'Accept your team invitation';
      bodyCopy =
        'You have been invited to join a business workspace on Techmithra GST Billing. Click below to accept the invitation and set up your login.';
      ctaLabel = 'Accept Invitation';
      break;
    case 'magiclink':
      subject = 'Your sign-in link — Techmithra GST Billing';
      headline = 'Sign in to Techmithra GST Billing';
      bodyCopy = 'Use the secure one-time link below to sign in to your workspace.';
      ctaLabel = 'Sign In';
      break;
    case 'email_change':
      subject = 'Confirm your new email — Techmithra GST Billing';
      headline = 'Confirm email address change';
      bodyCopy = input.newEmail
        ? `Confirm changing your Techmithra GST Billing email address to ${escapeHtml(input.newEmail)}.`
        : 'Confirm your updated email address for Techmithra GST Billing.';
      ctaLabel = 'Confirm Email Change';
      break;
    case 'reauthentication':
      subject = `${input.token ?? ''} is your Techmithra verification code`;
      headline = 'Security verification code';
      bodyCopy = 'Enter the 6-digit verification code below to confirm this sensitive action.';
      ctaLabel = '';
      break;
    case 'signup':
    default:
      break;
  }

  const safeUrl = input.confirmationUrl ? escapeHtml(input.confirmationUrl) : '';
  const safeToken = input.token ? escapeHtml(input.token) : '';

  const ctaSection =
    safeUrl && ctaLabel
      ? `<div style="margin:28px 0;">
          <a href="${safeUrl}" style="display:inline-block;background-color:#0F4C81;color:#FFFFFF;text-decoration:none;font-weight:600;font-size:15px;padding:12px 24px;border-radius:8px;">
            ${escapeHtml(ctaLabel)}
          </a>
        </div>`
      : '';

  const tokenSection = safeToken
    ? `<div style="margin:20px 0;padding:14px 16px;background-color:#F1F5F9;border:1px solid #E2E8F0;border-radius:8px;">
        <div style="font-size:12px;color:#475569;text-transform:uppercase;letter-spacing:0.05em;margin-bottom:4px;">Verification Code</div>
        <div style="font-size:22px;font-weight:700;letter-spacing:0.18em;color:#0F172A;font-family:monospace;">${safeToken}</div>
      </div>`
    : '';

  const html = `<!DOCTYPE html>
<html lang="en">
  <body style="margin:0;padding:0;background-color:#F8FAFC;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0F172A;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#FFFFFF;border:1px solid #E2E8F0;border-radius:12px;overflow:hidden;">
            <tr>
              <td style="background-color:#0F4C81;padding:20px 28px;color:#FFFFFF;">
                <div style="font-size:18px;font-weight:700;letter-spacing:-0.01em;">Techmithra GST Billing</div>
                <div style="font-size:12px;color:#BAE6FD;margin-top:2px;">Smart Billing. Simple Business.</div>
              </td>
            </tr>
            <tr>
              <td style="padding:28px;">
                <h1 style="margin:0 0 12px 0;font-size:20px;font-weight:700;color:#0F172A;">${escapeHtml(headline)}</h1>
                <p style="margin:0 0 12px 0;font-size:14px;line-height:1.6;color:#334155;">Hello ${greetingName},</p>
                <p style="margin:0 0 16px 0;font-size:14px;line-height:1.6;color:#334155;">${bodyCopy}</p>
                ${ctaSection}
                ${tokenSection}
                ${
                  safeUrl
                    ? `<p style="margin:18px 0 0 0;font-size:12px;line-height:1.5;color:#64748B;word-break:break-all;">If the button does not work, copy and paste this link into your browser:<br/><a href="${safeUrl}" style="color:#0F4C81;">${safeUrl}</a></p>`
                    : ''
                }
                <p style="margin:24px 0 0 0;font-size:12px;color:#64748B;">If you did not request this email, you can safely ignore it.</p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const textLines = [
    'Techmithra GST Billing — Smart Billing. Simple Business.',
    '',
    headline,
    '',
    `Hello ${input.fullName?.trim() || 'Business Owner'},`,
    bodyCopy,
    input.confirmationUrl ? `\nLink: ${input.confirmationUrl}` : '',
    input.token ? `\nVerification Code: ${input.token}` : '',
    '\nIf you did not request this email, you can safely ignore it.',
  ].filter(Boolean);

  return {
    subject,
    html,
    text: textLines.join('\n'),
  };
}
