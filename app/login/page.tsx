import type { Metadata } from 'next';
import Link from 'next/link';
import { LoginForm } from '@/components/auth/login-form';
import { Card, CardBody } from '@/components/ui/card';
import { isSupabaseConfigured } from '@/lib/env';

export const metadata: Metadata = { title: 'Sign in' };

function safeNext(value: string | undefined): string {
  if (!value) return '/dashboard';
  if (!value.startsWith('/') || value.startsWith('//')) return '/dashboard';
  return value;
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const params = await searchParams;
  const nextPath = safeNext(params.next);
  const configured = isSupabaseConfigured();

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 px-5 py-12">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-blue-300">ENGLISH AIdol</p>
        <h1 className="mt-2 text-2xl font-semibold text-content">Sign in</h1>
        <p className="mt-1.5 text-sm text-content-muted">
          Your account keeps notes and progress in sync across your devices.
        </p>
      </div>

      {configured ? (
        <Card>
          <CardBody className="py-5">
            <LoginForm nextPath={nextPath} initialError={params.error ?? null} />
          </CardBody>
        </Card>
      ) : (
        <Card>
          <CardBody className="space-y-3 py-5 text-sm">
            <p className="font-medium text-content">Supabase is not configured</p>
            <p className="text-content-muted">
              Sign-in needs a Supabase project. Copy <code className="font-mono text-xs">.env.example</code> to{' '}
              <code className="font-mono text-xs">.env.local</code>, add the project URL and anon key, then restart the app.
            </p>
            <p className="text-xs text-content-faint">
              Until then you can use the app in local-only mode. Notes stay on this device.
            </p>
            <Link
              href="/dashboard"
              className="inline-flex h-10 items-center justify-center rounded-xl border border-emerald-500/40 bg-emerald-600 px-4 text-sm font-medium text-white hover:bg-emerald-500"
            >
              Continue without an account
            </Link>
          </CardBody>
        </Card>
      )}

      <p className="text-center text-xs text-content-faint">
        Cloud AI and sync need a connection. Local notes do not.
      </p>
    </main>
  );
}
