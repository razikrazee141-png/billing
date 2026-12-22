import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  LOCAL_SESSION_COOKIE,
  signSessionToken,
  verifyPassword,
} from '@/lib/local/session';
import { readLocalStore } from '@/lib/local/store';
import { getSupabaseEnv } from '@/lib/supabase/env';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { apiError } from '@/lib/utils';

const loginSchema = z.object({
  email: z.string().trim().email('Valid email address is required').toLowerCase(),
  password: z.string().min(1, 'Password is required'),
});

export async function POST(request: NextRequest) {
  const body = await request.json();
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return apiError('Validation failed', 400, parsed.error.flatten());
  }

  const { email, password } = parsed.data;

  if (getSupabaseEnv().isConfigured) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      if (error.message.toLowerCase().includes('email not confirmed')) {
        return apiError(
          'Email confirmation is enabled in Supabase. Turn off Confirm email in Authentication settings to use email and password sign-in.',
          403,
          { code: 'email_confirmation_enabled' },
        );
      }
      return apiError(error.message, 401);
    }
    return NextResponse.json({ ok: true });
  }

  const store = readLocalStore();
  const user = store.users.find((u) => u.email.toLowerCase() === email);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    return apiError('Invalid email or password.', 401);
  }

  const hasOrg = store.organization_users.some(
    (m) => m.user_id === user.id && m.is_active,
  );

  const sessionToken = signSessionToken({ userId: user.id, email: user.email });
  const response = NextResponse.json({
    ok: true,
    redirectTo: hasOrg ? '/dashboard' : '/onboarding',
  });
  response.cookies.set(LOCAL_SESSION_COOKIE, sessionToken, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 7 * 24 * 60 * 60,
  });
  return response;
}
