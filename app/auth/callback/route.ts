import type { EmailOtpType } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

const VALID_EMAIL_OTP_TYPES = new Set<EmailOtpType>([
  'signup',
  'invite',
  'magiclink',
  'recovery',
  'email_change',
  'email',
]);

function safeNext(value: string | null): string {
  if (!value || !value.startsWith('/') || value.startsWith('//')) return '/dashboard';
  return value;
}

function loginErrorRedirect(origin: string, code: string, nextPath: string): NextResponse {
  const target = new URL('/login', origin);
  target.searchParams.set('error', code);
  if (nextPath !== '/dashboard') {
    target.searchParams.set('next', nextPath);
  }
  return NextResponse.redirect(target);
}

/** Exchanges an email-link code or OTP token hash for a session, then redirects. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const nextPath = safeNext(url.searchParams.get('next'));
  const providerError = url.searchParams.get('error');
  const code = url.searchParams.get('code');
  const tokenHash = url.searchParams.get('token_hash');
  const typeParam = url.searchParams.get('type');

  if (providerError) {
    return loginErrorRedirect(url.origin, 'link_failed', nextPath);
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return loginErrorRedirect(url.origin, 'not_configured', nextPath);
  }

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      return loginErrorRedirect(url.origin, 'link_failed', nextPath);
    }
    return NextResponse.redirect(new URL(nextPath, url.origin));
  }

  if (tokenHash && typeParam && VALID_EMAIL_OTP_TYPES.has(typeParam as EmailOtpType)) {
    const { error } = await supabase.auth.verifyOtp({
      type: typeParam as EmailOtpType,
      token_hash: tokenHash,
    });
    if (error) {
      return loginErrorRedirect(url.origin, 'link_failed', nextPath);
    }
    return NextResponse.redirect(new URL(nextPath, url.origin));
  }

  return loginErrorRedirect(url.origin, 'missing_code', nextPath);
}
