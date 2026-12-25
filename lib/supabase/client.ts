'use client';

import { createBrowserClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import { isSupabaseConfigured, publicEnv } from '@/lib/env';

let browserClient: SupabaseClient | null = null;

/**
 * Returns a singleton browser Supabase client, or null when the public
 * environment is not configured. Callers must handle null instead of
 * assuming a connection exists.
 */
export function getSupabaseBrowserClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  if (browserClient) return browserClient;

  browserClient = createBrowserClient(
    publicEnv.supabaseUrl as string,
    publicEnv.supabaseAnonKey as string,
  );
  return browserClient;
}
