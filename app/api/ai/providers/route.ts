import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/api/auth-guard';
import { getProviderInfo } from '@/lib/ai/registry';
import {
  isProviderId,
  parseFallbackChain,
  parseTaskRouting,
} from '@/lib/ai/router';
import { serverEnv } from '@/lib/env/server';

export const dynamic = 'force-dynamic';

/** Availability and routing information for the settings screen. */
export async function GET() {
  const guard = await requireUser();
  if (!guard.ok) return guard.response;

  const env = serverEnv();
  const providers = getProviderInfo();
  const defaultProvider = env.AI_DEFAULT_PROVIDER?.trim() ?? '';

  return NextResponse.json({
    providers: providers.map((provider) => ({
      provider: provider.provider,
      label: provider.label,
      configured: provider.configured,
      defaultModel: provider.defaultModel,
      models: provider.models,
    })),
    configuredCount: providers.filter((provider) => provider.configured).length,
    routing: {
      defaultProvider: isProviderId(defaultProvider) ? defaultProvider : null,
      defaultModel: env.AI_DEFAULT_MODEL?.trim() ?? null,
      fallback: parseFallbackChain(env.AI_FALLBACK_CHAIN),
      tasks: parseTaskRouting(env.AI_TASK_ROUTING),
    },
  });
}
