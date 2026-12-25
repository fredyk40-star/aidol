import type { Metadata } from 'next';
import { DashboardOverview } from '@/features/dashboard/overview';
import { getServerUser } from '@/lib/supabase/server';

export const metadata: Metadata = { title: 'Dashboard' };

export default async function DashboardPage() {
  const { user } = await getServerUser();
  return <DashboardOverview email={user?.email ?? null} />;
}
