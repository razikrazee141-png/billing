import { NextRequest, NextResponse } from 'next/server';
import { Webhook } from 'standardwebhooks';
import { sendEmailViaResend } from '@/lib/email/resend';
import {
  buildAuthEmailContent,
  buildSupabaseVerifyUrl,
} from '@/lib/email/templates';
import { apiError } from '@/lib/utils';

interface SupabaseSendEmailPayload {
  user: {
    id: string;
    email: string;
    new_email?: string;
    user_metadata?: {
      full_name?: string;
    };
  };
  email_data: {
    token: string;
    token_hash: string;
    redirect_to: string;
    email_action_type: string;
    site_url: string;
    token_new?: string;
    token_hash_new?: string;
    old_email?: string;
  };
}

/**
 * Supabase Auth "Send Email" Hook (HTTP)
 * Verifies the Standard Webhooks signature via SEND_EMAIL_HOOK_SECRET
 * and dispatches branded transactional auth emails via Resend.
 */
export async function POST(request: NextRequest) {
  const hookSecret = process.env.SEND_EMAIL_HOOK_SECRET;
  if (!hookSecret) {
    return apiError('SEND_EMAIL_HOOK_SECRET is not configured.', 503);
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!supabaseUrl) {
    return apiError('NEXT_PUBLIC_SUPABASE_URL is not configured.', 503);
  }

  const payload = await request.text();
  const headers = Object.fromEntries(request.headers.entries());
  const normalizedSecret = hookSecret.replace(/^v1,whsec_/, '');

  let verified: SupabaseSendEmailPayload;
  try {
    const wh = new Webhook(normalizedSecret);
    verified = wh.verify(payload, headers) as SupabaseSendEmailPayload;
  } catch {
    return apiError('Invalid Supabase Auth hook signature', 401);
  }

  const { user, email_data } = verified;
  const fullName = user.user_metadata?.full_name ?? null;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || email_data.redirect_to || 'http://localhost:3000';
  const redirectTo = email_data.redirect_to || `${appUrl.replace(/\/+$/, '')}/auth/callback`;

  try {
    if (email_data.email_action_type === 'email_change' && user.new_email) {
      // Secure Email Change sends two emails when token_hash_new is present
      if (email_data.token_hash_new) {
        const currentUrl = buildSupabaseVerifyUrl({
          supabaseUrl,
          tokenHash: email_data.token_hash_new,
          type: 'email_change',
          redirectTo,
        });
        const currentEmailContent = buildAuthEmailContent({
          actionType: 'email_change',
          recipientEmail: user.email,
          fullName,
          token: email_data.token,
          confirmationUrl: currentUrl,
          newEmail: user.new_email,
        });
        await sendEmailViaResend({
          to: user.email,
          ...currentEmailContent,
        });
      }

      const newUrl = buildSupabaseVerifyUrl({
        supabaseUrl,
        tokenHash: email_data.token_hash,
        type: 'email_change',
        redirectTo,
      });
      const newEmailContent = buildAuthEmailContent({
        actionType: 'email_change',
        recipientEmail: user.new_email,
        fullName,
        token: email_data.token_new || email_data.token,
        confirmationUrl: newUrl,
        newEmail: user.new_email,
      });
      await sendEmailViaResend({
        to: user.new_email,
        ...newEmailContent,
      });
    } else {
      const confirmationUrl =
        email_data.token_hash && email_data.email_action_type !== 'reauthentication'
          ? buildSupabaseVerifyUrl({
              supabaseUrl,
              tokenHash: email_data.token_hash,
              type: email_data.email_action_type,
              redirectTo,
            })
          : undefined;

      const rendered = buildAuthEmailContent({
        actionType: email_data.email_action_type,
        recipientEmail: user.email,
        fullName,
        token: email_data.token,
        confirmationUrl,
      });

      await sendEmailViaResend({
        to: user.email,
        ...rendered,
      });
    }

    return NextResponse.json({}, { status: 200 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to send auth email via Resend';
    return apiError(message, 500);
  }
}
