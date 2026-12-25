import { z } from 'zod';
import { requireUser } from '@/lib/api/auth-guard';
import { jsonError, readJson, validationError } from '@/lib/api/http';
import { getConfiguredAdapters } from '@/lib/ai/registry';
import {
  buildRoutePlan,
  isProviderId,
  parseFallbackChain,
  parseTaskRouting,
  streamRouted,
} from '@/lib/ai/router';
import { AI_TASKS } from '@/lib/ai/types';
import { serverEnv, rateLimitConfig } from '@/lib/env/server';
import { checkRateLimit, pruneRateLimitBuckets } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const testSchema = z.object({
  provider: z.string().optional(),
  model: z.string().min(1).max(120).optional(),
  task: z.enum(AI_TASKS).optional(),
});

export async function POST(request: Request) {
  const guard = await requireUser();
  if (!guard.ok) return guard.response;

  const limits = rateLimitConfig();
  pruneRateLimitBuckets();
  const rate = checkRateLimit(`ai-test:${guard.user.id}`, limits.max, limits.windowSeconds);
  if (!rate.allowed) {
    return jsonError(429, 'rate_limited', 'Too many AI requests. Try again shortly.');
  }

  const body = await readJson(request);
  const parsed = testSchema.safeParse(body);
  if (!parsed.success) return validationError(parsed.error);

  const adapters = getConfiguredAdapters();
  if (Object.keys(adapters).length === 0) {
    return jsonError(503, 'not_configured', 'No AI provider key is set on the server.');
  }

  const env = serverEnv();
  const plan = buildRoutePlan({
    task: parsed.data.task,
    routing: parseTaskRouting(env.AI_TASK_ROUTING),
    defaultProvider: env.AI_DEFAULT_PROVIDER,
    defaultModel: env.AI_DEFAULT_MODEL,
    fallback: parseFallbackChain(env.AI_FALLBACK_CHAIN),
  });

  const requestedProvider = parsed.data.provider?.trim() ?? '';
  if (isProviderId(requestedProvider) && adapters[requestedProvider]) {
    const explicit = {
      provider: requestedProvider,
      model: parsed.data.model?.trim() || adapters[requestedProvider].defaultModel,
    };
    const filtered = plan.filter(
      (target) => !(target.provider === explicit.provider && target.model === explicit.model),
    );
    plan.splice(0, plan.length, explicit, ...filtered);
  }

  const startedAt = Date.now();
  let text = '';
  let error: string | null = null;
  let target: { provider: string; model: string } | null = null;

  try {
    const result = await streamRouted({
      plan,
      adapters,
      messages: [{ role: 'user', content: 'Reply with the single word: ok' }],
      maxTokens: 16,
      onEvent: () => {},
    });
    target = result.target ? { provider: result.target.provider, model: result.target.model } : null;
    text = result.text;
    if (!result.target) {
      error = result.attempts.at(-1)?.error ?? 'No provider available.';
    }
  } catch (cause) {
    error = cause instanceof Error ? cause.message : 'Provider test failed.';
  }

  const latencyMs = Date.now() - startedAt;
  if (error) {
    return jsonError(502, 'provider_error', error, { latencyMs, target });
  }

  return Response.json({ ok: true, target, latencyMs, preview: text.slice(0, 120) });
}