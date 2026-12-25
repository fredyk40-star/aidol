import 'server-only';

import type { SupabaseClient, User } from '@supabase/supabase-js';
import type { NextResponse } from 'next/server';
import { isSupabaseConfigured } from '@/lib/env';
import { jsonError } from '@/lib/api/http';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export type GuardResult =
  | { ok: true; user: User; supabase: SupabaseClient }
  | { ok: false; response: NextResponse };

/**
 * Every data route calls this first. No user, no data.
 * 503 means the deployment is not configured yet; 401 means sign in.
 */
export async function requireUser(): Promise<GuardResult> {
  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      response: jsonError(
        503,
        'not_configured',
        'Supabase is not configured. Add the public Supabase values to the environment.',
      ),
    };
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return {
      ok: false,
      response: jsonError(503, 'not_configured', 'Supabase client could not be created.'),
    };
  }

  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    return { ok: false, response: jsonError(401, 'unauthenticated', 'Sign in to continue.') };
  }

  return { ok: true, user: data.user, supabase };
}
