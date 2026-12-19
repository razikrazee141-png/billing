import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getResendConfig, sendEmailViaResend } from '@/lib/email/resend';
import { buildAuthEmailContent } from '@/lib/email/templates';
import {
  hashPassword,
  hashVerificationToken,
} from '@/lib/local/session';
import { newUuid, readLocalStore, writeLocalStore } from '@/lib/local/store';
import { getSupabaseEnv } from '@/lib/supabase/env';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { apiError } from '@/lib/utils';

const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required').max(100),
  email: z.string().trim().email('Valid email address is required').toLowerCase(),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
});

export async function POST(request: NextRequest) {
  const body = await request.json();
  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    return apiError('Validation failed', 400, parsed.error.flatten());
  }

  const { fullName, email, password } = parsed.data;
  const origin = process.env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin;

  if (getSupabaseEnv().isConfigured) {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName },
        emailRedirectTo: `${origin.replace(/\/+$/, '')}/auth/callback`,
      },
    });
    if (error) return apiError(error.message, 400);
    return NextResponse.json({
      hasSession: Boolean(data.session),
      requiresVerification: !data.session,
      email,
    });
  }

  // Local standalone mode (Supabase skipped) + Resend verification
  const store = readLocalStore();
  const existing = store.users.find((u) => u.email.toLowerCase() === email);
  if (existing && existing.emailVerified) {
    return apiError('An account with this email already exists. Please sign in.', 409);
  }

  const rawToken = crypto.randomBytes(24).toString('hex');
  const tokenHash = hashVerificationToken(rawToken);
  const passwordHash = hashPassword(password);

  if (existing) {
    existing.fullName = fullName;
    existing.passwordHash = passwordHash;
    existing.verificationTokenHash = tokenHash;
  } else {
    store.users.push({
      id: newUuid(),
      email,
      fullName,
      passwordHash,
      emailVerified: false,
      verificationTokenHash: tokenHash,
      activeOrganizationId: null,
      createdAt: new Date().toISOString(),
    });
  }
  writeLocalStore(store);

  const verifyUrl = `${origin.replace(/\/+$/, '')}/auth/confirm?token_hash=${encodeURIComponent(
    rawToken,
  )}&type=signup`;

  const { isConfigured: resendConfigured } = getResendConfig();
  let emailSentViaResend = false;
  if (resendConfigured) {
    try {
      const content = buildAuthEmailContent({
        actionType: 'signup',
        recipientEmail: email,
        fullName,
        confirmationUrl: verifyUrl,
      });
      await sendEmailViaResend({ to: email, ...content });
      emailSentViaResend = true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to send verification email';
      return apiError(msg, 502);
    }
  }

  return NextResponse.json(
    {
      hasSession: false,
      requiresVerification: true,
      email,
      emailSentViaResend,
      ...( !emailSentViaResend && process.env.NODE_ENV !== 'production'
        ? { devVerifyUrl: verifyUrl }
        : {} ),
    },
    { status: 201 },
  );
}
