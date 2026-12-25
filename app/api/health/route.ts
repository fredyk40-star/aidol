import { NextResponse } from 'next/server';
import { isSupabaseConfigured } from '@/lib/env';
import { getProviderInfo } from '@/lib/ai/registry';

export const dynamic = 'force-dynamic';

/** Reports configuration state only. Never returns secret values. */
export async function GET() {
  const providers = getProviderInfo();

  return NextResponse.json({
    status: 'ok',
    time: new Date().toISOString(),
    supabase: isSupabaseConfigured() ? 'configured' : 'missing',
    ai: {
      configuredProviders: providers.filter((p) => p.configured).map((p) => p.provider),
    },
  });
}
