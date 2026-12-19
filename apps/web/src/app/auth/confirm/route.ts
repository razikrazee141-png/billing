import { type EmailOtpType } from '@supabase/supabase-js';
import { NextResponse, type NextRequest } from 'next/server';
import {
  hashVerificationToken,
  LOCAL_SESSION_COOKIE,
  signSessionToken,
} from '@/lib/local/session';
import { readLocalStore, writeLocalStore } from '@/lib/local/store';
import { getSupabaseEnv } from '@/lib/supabase/env';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const tokenHash = searchParams.get('token_hash');
  const type = searchParams.get('type') as EmailOtpType | null;
  const next = searchParams.get('next') ?? '/dashboard';

  if (getSupabaseEnv().isConfigured) {
    if (tokenHash && type) {
      const supabase = await createSupabaseServerClient();
      const { error } = await supabase.auth.verifyOtp({
        type,
        token_hash: tokenHash,
      });

      if (!error) {
        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (user) {
          const { data: memberships } = await supabase
            .from('organization_users')
            .select('organization_id')
            .eq('user_id', user.id)
            .limit(1);

          const destination =
            !memberships || memberships.length === 0 ? '/onboarding' : next;
          return NextResponse.redirect(`${origin}${destination}`);
        }
      }
    }
    return NextResponse.redirect(`${origin}/login?error=verification_failed`);
  }

  // Local mode verification
  if (!tokenHash) {
    return NextResponse.redirect(`${origin}/login?error=verification_failed`);
  }

  const expectedHash = hashVerificationToken(tokenHash);
  const store = readLocalStore();
  const user = store.users.find((u) => u.verificationTokenHash === expectedHash);
  if (!user) {
    return NextResponse.redirect(`${origin}/login?error=verification_failed`);
  }

  user.emailVerified = true;
  user.verificationTokenHash = null;
  writeLocalStore(store);

  const hasOrg = store.organization_users.some(
    (m) => m.user_id === user.id && m.is_active,
  );
  const destination = hasOrg ? next : '/onboarding';
  const sessionToken = signSessionToken({ userId: user.id, email: user.email });

  const response = NextResponse.redirect(`${origin}${destination}`);
  response.cookies.set(LOCAL_SESSION_COOKIE, sessionToken, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 7 * 24 * 60 * 60,
  });
  return response;
}
