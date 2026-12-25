import 'server-only';

import { createAnthropicAdapter } from '@/lib/ai/adapters/anthropic';
import { createGeminiAdapter } from '@/lib/ai/adapters/gemini';
import { createOpenAICompatibleAdapter } from '@/lib/ai/adapters/openai-compatible';
import { MODEL_CATALOG, PROVIDER_LABELS, defaultModelFor } from '@/lib/ai/models';
import { PROVIDER_IDS, type AIAdapter, type ProviderId } from '@/lib/ai/types';
import { serverEnv } from '@/lib/env/server';

export type ProviderKeys = Partial<Record<ProviderId, string>>;

export interface ProviderInfo {
  provider: ProviderId;
  label: string;
  configured: boolean;
  defaultModel: string;
  models: readonly { id: string; label: string }[];
}

function keysFromEnv(): ProviderKeys {
  const env = serverEnv();
  const keys: ProviderKeys = {};
  if (env.GEMINI_API_KEY?.trim()) keys.gemini = env.GEMINI_API_KEY.trim();
  if (env.OPENAI_API_KEY?.trim()) keys.openai = env.OPENAI_API_KEY.trim();
  if (env.ANTHROPIC_API_KEY?.trim()) keys.anthropic = env.ANTHROPIC_API_KEY.trim();
  if (env.OPENROUTER_API_KEY?.trim()) keys.openrouter = env.OPENROUTER_API_KEY.trim();
  return keys;
}

/** Builds adapters for every configured provider. Keys stay on the server. */
export function createAdapterRegistry(keys: ProviderKeys): Partial<Record<ProviderId, AIAdapter>> {
  const env = serverEnv();
  const adapters: Partial<Record<ProviderId, AIAdapter>> = {};

  if (keys.gemini) {
    adapters.gemini = createGeminiAdapter({
      apiKey: keys.gemini,
      models: MODEL_CATALOG.gemini,
      defaultModel: defaultModelFor('gemini'),
    });
  }

  if (keys.openai) {
    adapters.openai = createOpenAICompatibleAdapter({
      apiKey: keys.openai,
      baseUrl: 'https://api.openai.com/v1',
      provider: 'openai',
      models: MODEL_CATALOG.openai,
      defaultModel: defaultModelFor('openai'),
    });
  }

  if (keys.anthropic) {
    adapters.anthropic = createAnthropicAdapter({
      apiKey: keys.anthropic,
      models: MODEL_CATALOG.anthropic,
      defaultModel: defaultModelFor('anthropic'),
    });
  }

  if (keys.openrouter) {
    adapters.openrouter = createOpenAICompatibleAdapter({
      apiKey: keys.openrouter,
      baseUrl: 'https://openrouter.ai/api/v1',
      provider: 'openrouter',
      models: MODEL_CATALOG.openrouter,
      defaultModel: defaultModelFor('openrouter'),
      extraHeaders: {
        'HTTP-Referer': env.OPENROUTER_SITE_URL?.trim() || 'http://localhost:3000',
        'X-Title': env.OPENROUTER_APP_NAME?.trim() || 'ENGLISH AIdol',
      },
    });
  }

  return adapters;
}

export function getConfiguredAdapters(): Partial<Record<ProviderId, AIAdapter>> {
  return createAdapterRegistry(keysFromEnv());
}

/**
 * Reports availability only. Never returns or logs key values, so this is safe
 * to send to the browser.
 */
export function getProviderInfo(): ProviderInfo[] {
  const keys = keysFromEnv();
  return PROVIDER_IDS.map((provider) => ({
    provider,
    label: PROVIDER_LABELS[provider],
    configured: Boolean(keys[provider]),
    defaultModel: defaultModelFor(provider),
    models: MODEL_CATALOG[provider],
  }));
}
