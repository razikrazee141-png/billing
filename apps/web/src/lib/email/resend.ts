import { Resend } from 'resend';

export function getResendConfig() {
  const apiKey = process.env.RESEND_API_KEY ?? '';
  const fromEmail =
    process.env.EMAIL_FROM?.trim() || 'Techmithra GST Billing <onboarding@resend.dev>';

  return {
    apiKey,
    fromEmail,
    isConfigured: Boolean(apiKey && !apiKey.startsWith('re_xxxx')),
  };
}

export function createResendClient() {
  const { apiKey } = getResendConfig();
  if (!apiKey) {
    throw new Error('RESEND_API_KEY is not configured.');
  }
  return new Resend(apiKey);
}

export async function sendEmailViaResend(params: {
  to: string | string[];
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
}) {
  const { fromEmail, isConfigured } = getResendConfig();
  if (!isConfigured) {
    throw new Error('Resend is not configured. Set RESEND_API_KEY in your environment.');
  }

  const resend = createResendClient();
  const { data, error } = await resend.emails.send({
    from: fromEmail,
    to: Array.isArray(params.to) ? params.to : [params.to],
    subject: params.subject,
    html: params.html,
    text: params.text,
    ...(params.replyTo ? { replyTo: params.replyTo } : {}),
  });

  if (error) {
    throw new Error(`Resend API error: ${error.message}`);
  }
  return data;
}
