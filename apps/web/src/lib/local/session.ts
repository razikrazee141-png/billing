import { cookies } from 'next/headers';
import { LOCAL_SESSION_COOKIE, verifySessionToken } from './crypto';

export * from './crypto';

export async function getLocalSessionFromCookies() {
  const cookieStore = await cookies();
  const token = cookieStore.get(LOCAL_SESSION_COOKIE)?.value;
  return verifySessionToken(token);
}
