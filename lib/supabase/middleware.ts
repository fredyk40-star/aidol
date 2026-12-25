import { createServerClient } from '@supabase/ssr';
import type { User } from '@supabase/supabase-js';
import { NextResponse, type NextRequest } from 'next/server';
import { isSupabaseConfigured, publicEnv } from '@/lib/env';

interface SupabaseCookieOptions {
  domain?: string;
  path?: string;
  maxAge?: number;
  expires?: Date;
  httpOnly?: boolean;
  secure?: boolean;
  sameSite?: boolean | 'lax' | 'strict' | 'none';
}

interface SupabaseCookieToSet {
  name: string;
  value: string;
  options: SupabaseCookieOptions;
}

export interface SessionUpdateResult {
  response: NextResponse;
  user: User | null;
}

/**
 * Refreshes the Supabase session cookie on navigation and returns the verified user.
 * When Supabase is not configured this is a pass-through: the app shows a
 * setup screen instead of redirecting in a loop.
 */
export async function updateSession(request: NextRequest): Promise<SessionUpdateResult> {
  let response = NextResponse.next({ request });

  if (!isSupabaseConfigured()) return { response, user: null };

  const supabase = createServerClient(
    publicEnv.supabaseUrl as string,
    publicEnv.supabaseAnonKey as string,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet: SupabaseCookieToSet[]) {
          for (const { name, value } of cookiesToSet) {
            request.cookies.set(name, value);
          }
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
        },
      },
    },
  );

  // Must be awaited: it refreshes the token and writes the new cookie.
  const { data, error } = await supabase.auth.getUser();

  return { response, user: error ? null : data.user };
}
