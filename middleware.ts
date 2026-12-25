import { NextResponse, type NextRequest } from 'next/server';
import { updateSession } from '@/lib/supabase/middleware';
import { isSupabaseConfigured } from '@/lib/env';

// /offline stays public: it must load when sign-in is impossible.
const PROTECTED_PREFIXES = [
  '/dashboard',
  '/notes',
  '/vocabulary',
  '/flashcards',
  '/reading',
  '/lessons',
  '/listening',
  '/writing',
  '/speaking',
  '/tutor',
  '/assessments',
  '/library',
  '/tools',
  '/progress',
  '/settings',
];

export async function middleware(request: NextRequest) {
  const { response, user } = await updateSession(request);

  if (!isSupabaseConfigured()) return response;

  const { pathname } = request.nextUrl;
  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );

  if (!isProtected || user) return response;

  const loginUrl = request.nextUrl.clone();
  loginUrl.pathname = '/login';
  loginUrl.search = '';
  loginUrl.searchParams.set('next', pathname);

  const redirectResponse = NextResponse.redirect(loginUrl);
  for (const cookie of response.cookies.getAll()) {
    redirectResponse.cookies.set(cookie);
  }
  return redirectResponse;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|icons/|sw.js|manifest.webmanifest).*)'],
};
