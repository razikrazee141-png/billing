import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { hashPassword, LOCAL_SESSION_COOKIE, signSessionToken } from '@/lib/local/session';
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

  if (getSupabaseEnv().isConfigured) {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName } },
    });
    if (error) return apiError(error.message, 400);
    if (!data.session) {
      return apiError(
        'Email confirmation is enabled in Supabase. Turn off Confirm email in Authentication → Sign In / Providers to create an account with email and password only.',
        409,
        { code: 'email_confirmation_enabled' },
      );
    }
    return NextResponse.json({ hasSession: true, redirectTo: '/onboarding' }, { status: 201 });
  }

  const store = readLocalStore();
  const existing = store.users.find((user) => user.email.toLowerCase() === email);
  if (existing) {
    return apiError('An account with this email already exists. Please sign in.', 409);
  }

  const user = {
    id: newUuid(),
    email,
    fullName,
    passwordHash: hashPassword(password),
    emailVerified: true,
    verificationTokenHash: null,
    activeOrganizationId: null,
    createdAt: new Date().toISOString(),
  };

  store.users.push(user);
  writeLocalStore(store);

  const response = NextResponse.json(
    { hasSession: true, redirectTo: '/onboarding' },
    { status: 201 },
  );
  response.cookies.set(LOCAL_SESSION_COOKIE, signSessionToken({ userId: user.id, email }), {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 7 * 24 * 60 * 60,
  });
  return response;
}
