'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/field';
import { Spinner } from '@/components/ui/states';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';

type Mode = 'password' | 'magic-link';

const CALLBACK_ERROR_MESSAGES: Record<string, string> = {
  link_failed:
    'That sign-in link expired, was already used, or was opened in a different browser. Request a new email link below.',
  missing_code:
    'The sign-in link was missing its verification code. Request a new email link below.',
  not_configured: 'Authentication is not configured on this deployment yet.',
};

function resolveInitialError(code: string | null | undefined): string | null {
  if (!code) return null;
  return CALLBACK_ERROR_MESSAGES[code] ?? 'Sign-in could not be completed. Please try again.';
}

export function LoginForm({
  nextPath,
  initialError = null,
}: {
  nextPath: string;
  initialError?: string | null;
}) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState<Mode>(
    initialError === 'link_failed' || initialError === 'missing_code' ? 'magic-link' : 'password',
  );
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(() => resolveInitialError(initialError));
  const [notice, setNotice] = useState<string | null>(null);

  const handlePasswordSignIn = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setNotice(null);

    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setError('Supabase is not configured. Add the public values to the environment first.');
      return;
    }

    setPending(true);
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    setPending(false);

    if (signInError) {
      setError(signInError.message);
      return;
    }

    router.replace(nextPath);
    router.refresh();
  };

  const handleMagicLink = async () => {
    setError(null);
    setNotice(null);

    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setError('Supabase is not configured. Add the public values to the environment first.');
      return;
    }

    setPending(true);
    const { error: otpError } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}` },
    });
    setPending(false);

    if (otpError) {
      setError(otpError.message);
      return;
    }

    setNotice('Check your email for the sign-in link.');
  };

  return (
    <div className="space-y-5">
      <div className="flex gap-1 rounded-xl border border-line p-1" role="tablist" aria-label="Sign-in method">
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'password'}
          onClick={() => setMode('password')}
          className={
            mode === 'password'
              ? 'flex-1 rounded-lg bg-violet-500/15 px-3 py-2 text-sm font-medium text-violet-200'
              : 'flex-1 rounded-lg px-3 py-2 text-sm font-medium text-content-muted hover:text-content'
          }
        >
          Password
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'magic-link'}
          onClick={() => setMode('magic-link')}
          className={
            mode === 'magic-link'
              ? 'flex-1 rounded-lg bg-violet-500/15 px-3 py-2 text-sm font-medium text-violet-200'
              : 'flex-1 rounded-lg px-3 py-2 text-sm font-medium text-content-muted hover:text-content'
          }
        >
          Email link
        </button>
      </div>

      {mode === 'password' ? (
        <form onSubmit={handlePasswordSignIn} className="space-y-4">
          <Input
            label="Email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
          />
          <Input
            label="Password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Your password"
          />
          <Button type="submit" fullWidth disabled={pending}>
            {pending ? <Spinner /> : 'Sign in'}
          </Button>
        </form>
      ) : (
        <div className="space-y-4">
          <Input
            label="Email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
          />
          <Button fullWidth onClick={() => void handleMagicLink()} disabled={pending || email.trim().length === 0}>
            {pending ? <Spinner /> : 'Send sign-in link'}
          </Button>
        </div>
      )}

      {error ? (
        <p role="alert" className="rounded-lg border border-danger/30 bg-danger/5 px-3 py-2 text-sm text-danger">
          {error}
        </p>
      ) : null}

      {notice ? (
        <p role="status" className="rounded-lg border border-success/30 bg-success/5 px-3 py-2 text-sm text-success">
          {notice}
        </p>
      ) : null}
    </div>
  );
}
