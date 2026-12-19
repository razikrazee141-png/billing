// Supabase Edge Function alternative for Auth "Send Email" Hook using Resend.
// Deploy with: supabase functions deploy send-auth-email --no-verify-jwt
import { Webhook } from 'https://esm.sh/standardwebhooks@1.0.0';
import { Resend } from 'npm:resend@4.0.0';

const resend = new Resend(Deno.env.get('RESEND_API_KEY') ?? '');
const hookSecret = (Deno.env.get('SEND_EMAIL_HOOK_SECRET') ?? '').replace(/^v1,whsec_/, '');
const fromEmail = Deno.env.get('EMAIL_FROM') ?? 'Techmithra GST Billing <onboarding@resend.dev>';

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 });
  }

  const payload = await req.text();
  const headers = Object.fromEntries(req.headers);

  try {
    const wh = new Webhook(hookSecret);
    const { user, email_data } = wh.verify(payload, headers) as {
      user: { email: string; user_metadata?: { full_name?: string } };
      email_data: {
        token: string;
        token_hash: string;
        redirect_to: string;
        email_action_type: string;
      };
    };

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const verifyUrl = `${supabaseUrl}/auth/v1/verify?token=${encodeURIComponent(
      email_data.token_hash,
    )}&type=${encodeURIComponent(email_data.email_action_type)}&redirect_to=${encodeURIComponent(
      email_data.redirect_to,
    )}`;

    const { error } = await resend.emails.send({
      from: fromEmail,
      to: [user.email],
      subject:
        email_data.email_action_type === 'recovery'
          ? 'Reset your password — Techmithra GST Billing'
          : 'Verify your email — Techmithra GST Billing',
      html: `<h2>Techmithra GST Billing</h2><p>Please confirm your email by clicking below:</p><p><a href="${verifyUrl}">Verify Email Address</a></p><p>Verification code: <strong>${email_data.token}</strong></p>`,
    });

    if (error) throw error;

    return new Response(JSON.stringify({}), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Hook error';
    return new Response(JSON.stringify({ error: { message } }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }
});
