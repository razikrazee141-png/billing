import { createBrowserClient } from '@supabase/ssr';
import { getSupabaseEnv } from './env';

export function createSupabaseBrowserClient() {
  const { url, key } = getSupabaseEnv();
  return createBrowserClient(
    url || 'http://127.0.0.1:54321',
    key || 'public-anon-placeholder',
  );
}
