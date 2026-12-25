import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest, NextResponse } from 'next/server';

const mockExchangeCodeForSession = vi.fn();
const mockVerifyOtp = vi.fn();
const mockCreateServerSupabaseClient = vi.fn();
const mockUpdateSession = vi.fn();
const mockIsSupabaseConfigured = vi.fn();

vi.mock('@/lib/supabase/server', () => ({
  createServerSupabaseClient: mockCreateServerSupabaseClient,
}));

vi.mock('@/lib/supabase/middleware', () => ({
  updateSession: mockUpdateSession,
}));

vi.mock('@/lib/env', () => ({
  isSupabaseConfigured: mockIsSupabaseConfigured,
}));

describe('auth callback GET', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCreateServerSupabaseClient.mockResolvedValue({
      auth: {
        exchangeCodeForSession: mockExchangeCodeForSession,
        verifyOtp: mockVerifyOtp,
      },
    });
  });

  it('exchanges PKCE code and redirects to safe next path', async () => {
    mockExchangeCodeForSession.mockResolvedValue({ error: null });
    const { GET } = await import('@/app/auth/callback/route');

    const response = await GET(new Request('https://example.com/auth/callback?code=abc&next=/notes'));

    expect(mockExchangeCodeForSession).toHaveBeenCalledWith('abc');
    expect(response.status).toBe(307);
    expect(response.headers.get('location')).toBe('https://example.com/notes');
  });

  it('verifies token_hash with verifyOtp for magiclink emails', async () => {
    mockVerifyOtp.mockResolvedValue({ error: null });
    const { GET } = await import('@/app/auth/callback/route');

    const response = await GET(
      new Request('https://example.com/auth/callback?token_hash=hash123&type=magiclink&next=/progress'),
    );

    expect(mockVerifyOtp).toHaveBeenCalledWith({ type: 'magiclink', token_hash: 'hash123' });
    expect(response.headers.get('location')).toBe('https://example.com/progress');
  });

  it('blocks open redirects in next parameter', async () => {
    mockExchangeCodeForSession.mockResolvedValue({ error: null });
    const { GET } = await import('@/app/auth/callback/route');

    const response = await GET(
      new Request('https://example.com/auth/callback?code=abc&next=//evil.example'),
    );

    expect(response.headers.get('location')).toBe('https://example.com/dashboard');
  });

  it('redirects to login with link_failed when code exchange fails', async () => {
    mockExchangeCodeForSession.mockResolvedValue({ error: new Error('pkce missing') });
    const { GET } = await import('@/app/auth/callback/route');

    const response = await GET(
      new Request('https://example.com/auth/callback?code=abc&next=/notes'),
    );

    expect(response.headers.get('location')).toBe(
      'https://example.com/login?error=link_failed&next=%2Fnotes',
    );
  });

  it('redirects to login with missing_code when neither code nor token_hash is present', async () => {
    const { GET } = await import('@/app/auth/callback/route');

    const response = await GET(new Request('https://example.com/auth/callback'));

    expect(response.headers.get('location')).toBe('https://example.com/login?error=missing_code');
  });
});

describe('middleware auth gating', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIsSupabaseConfigured.mockReturnValue(true);
  });

  it('allows protected routes when updateSession returns an authenticated user (even with chunked cookies)', async () => {
    const passthrough = NextResponse.next();
    mockUpdateSession.mockResolvedValue({ response: passthrough, user: { id: 'user-1' } });
    const { middleware } = await import('@/middleware');

    const req = new NextRequest('https://example.com/dashboard', {
      headers: { cookie: 'sb-proj-auth-token.0=chunk0; sb-proj-auth-token.1=chunk1' },
    });
    const res = await middleware(req);

    expect(res).toBe(passthrough);
  });

  it('redirects unauthenticated requests on protected routes to /login with next', async () => {
    const passthrough = NextResponse.next();
    mockUpdateSession.mockResolvedValue({ response: passthrough, user: null });
    const { middleware } = await import('@/middleware');

    const req = new NextRequest('https://example.com/dashboard');
    const res = await middleware(req);

    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe('https://example.com/login?next=%2Fdashboard');
  });
});
