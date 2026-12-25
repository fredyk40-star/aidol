import { AppShell } from '@/components/layout/app-shell';
import { isSupabaseConfigured } from '@/lib/env';
import { getServerUser } from '@/lib/supabase/server';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const configured = isSupabaseConfigured();
  const { user } = await getServerUser();

  return (
    <AppShell
      email={user?.email ?? null}
      supabaseConfigured={configured}
      signedIn={Boolean(user)}
    >
      <div id="main-content">{children}</div>
    </AppShell>
  );
}
