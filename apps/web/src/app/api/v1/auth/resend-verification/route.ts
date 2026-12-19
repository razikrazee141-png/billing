import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getResendConfig, sendEmailViaResend } from '@/lib/email/resend';
import { buildAuthEmailContent } from '@/lib/email/templates';
import { hashVerificationToken } from '@/lib/local/session';
import { readLocalStore, writeLocalStore } from '@/lib/local/store';
import { getSupabaseEnv } from '@/lib/supabase/env';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { apiError } from '@/lib/utils';

const resendSchema = z.object({
  email: z.string().trim().email('Valid email address is required').toLowerCase(),
});

export async function POST(request: NextRequest) {
  const body = await request.json();
  const parsed = resendSchema.safeParse(body);
  if (!parsed.success) {
    return apiError('Validation failed', 400, parsed.error.flatten());
  }

  const origin = process.env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin;

  if (getSupabaseEnv().isConfigured) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: parsed.data.email,
      options: {
        emailRedirectTo: `${origin.replace(/\/+$/, '')}/auth/callback`,
      },
    });

    if (error) {
      return apiError(error.message, 400);
    }

    return NextResponse.json({
      sent: true,
      message: 'If an unverified account exists for this email, a verification link has been sent.',
    });
  }

  // Local mode + Resend
  const store = readLocalStore();
  const user = store.users.find((u) => u.email.toLowerCase() === parsed.data.email);

  if (!user || user.emailVerified) {
    return NextResponse.json({
      sent: true,
      message: 'If an unverified account exists for this email, a verification link has been sent.',
    });
  }

  const rawToken = crypto.randomBytes(24).toString('hex');
  user.verificationTokenHash = hashVerificationToken(rawToken);
  writeLocalStore(store);

  const verifyUrl = `${origin.replace(/\/+$/, '')}/auth/confirm?token_hash=${encodeURIComponent(
    rawToken,
  )}&type=signup`;

  const { isConfigured: resendConfigured } = getResendConfig();
  if (resendConfigured) {
    const content = buildAuthEmailContent({
      actionType: 'signup',
      recipientEmail: user.email,
      fullName: user.fullName,
      confirmationUrl: verifyUrl,
    });
    await sendEmailViaResend({ to: user.email, ...content });
    return NextResponse.json({
      sent: true,
      emailSentViaResend: true,
      message: 'Verification email sent via Resend. Check your inbox.',
    });
  }

  return NextResponse.json({
    sent: true,
    emailSentViaResend: false,
    message:
      'RESEND_API_KEY is not configured yet. Use the local verification link below to verify in dev mode.',
    ...(process.env.NODE_ENV !== 'production' ? { devVerifyUrl: verifyUrl } : {}),
  });
}
