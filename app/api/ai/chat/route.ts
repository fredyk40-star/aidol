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
import { AI_TASKS, type StreamEvent } from '@/lib/ai/types';
import { logAIUsage } from '@/lib/ai/usage';
import { serverEnv, rateLimitConfig } from '@/lib/env/server';
import { checkRateLimit, pruneRateLimitBuckets } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const messageSchema = z.object({
  role: z.enum(['system', 'user', 'assistant']),
  content: z.string().min(1).max(20_000),
});

const chatRequestSchema = z.object({
  task: z.enum(AI_TASKS).optional(),
  provider: z.string().optional(),
  model: z.string().min(1).max(120).optional(),
  messages: z.array(messageSchema).min(1).max(40),
  temperature: z.number().min(0).max(2).optional(),
  maxTokens: z.number().int().min(16).max(8_192).optional(),
});

/**
 * Streams the answer as newline-delimited JSON:
 *   {"type":"meta","provider":"gemini","model":"..."}
 *   {"type":"text","text":"..."}
 *   {"type":"usage","inputTokens":10,"outputTokens":20}
 *   {"type":"done","reason":"stop"}
 *   {"type":"error","message":"..."}
 */
export async function POST(request: Request) {
  const guard = await requireUser();
  if (!guard.ok) return guard.response;

  const limits = rateLimitConfig();
  pruneRateLimitBuckets();
  const rate = checkRateLimit(`ai:${guard.user.id}`, limits.max, limits.windowSeconds);
  if (!rate.allowed) {
    return jsonError(429, 'rate_limited', 'Too many AI requests. Try again shortly.', {
      retryAfterSeconds: Math.max(1, Math.ceil((rate.resetAt - Date.now()) / 1000)),
    });
  }

  const body = await readJson(request);
  const parsed = chatRequestSchema.safeParse(body);
  if (!parsed.success) return validationError(parsed.error);

  const adapters = getConfiguredAdapters();
  if (Object.keys(adapters).length === 0) {
    return jsonError(
      503,
      'not_configured',
      'No AI provider key is set on the server. Add at least one provider key to enable AI.',
    );
  }

  const env = serverEnv();
  const plan = buildRoutePlan({
    task: parsed.data.task,
    routing: parseTaskRouting(env.AI_TASK_ROUTING),
    defaultProvider: env.AI_DEFAULT_PROVIDER,
    defaultModel: env.AI_DEFAULT_MODEL,
    fallback: parseFallbackChain(env.AI_FALLBACK_CHAIN),
  });

  // An explicit choice from the UI goes first, then the configured plan.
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
  const encoder = new TextEncoder();
  const userId = guard.user.id;
  const task = parsed.data.task ?? null;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      const send = (payload: Record<string, unknown>) => {
        if (closed) return;
        controller.enqueue(encoder.encode(`${JSON.stringify(payload)}\n`));
      };

      const onEvent = (event: StreamEvent) => {
        if (event.type === 'text') send({ type: 'text', text: event.text });
        if (event.type === 'usage') {
          send({
            type: 'usage',
            inputTokens: event.inputTokens,
            outputTokens: event.outputTokens,
          });
        }
        if (event.type === 'done') send({ type: 'done', reason: event.reason });
      };

      try {
        const result = await streamRouted({
          plan,
          adapters,
          messages: parsed.data.messages,
          temperature: parsed.data.temperature,
          maxTokens: parsed.data.maxTokens,
          signal: request.signal,
          onEvent,
          onRoute: (target) =>
            send({ type: 'meta', provider: target.provider, model: target.model }),
        });

        if (!result.target) {
          send({
            type: 'error',
            message:
              result.attempts.length > 0
                ? `All providers failed. Last error: ${result.attempts.at(-1)?.error ?? 'unknown'}`
                : 'No provider is available for this route.',
          });
        }

        await logAIUsage(guard.supabase, {
          userId,
          provider: result.target?.provider ?? null,
          model: result.target?.model ?? null,
          task,
          promptTokens: result.usage.inputTokens,
          completionTokens: result.usage.outputTokens,
          totalTokens:
            result.usage.inputTokens !== null && result.usage.outputTokens !== null
              ? result.usage.inputTokens + result.usage.outputTokens
              : null,
          latencyMs: Date.now() - startedAt,
          status: result.target ? (result.attempts.length > 0 ? 'fallback' : 'ok') : 'error',
          errorMessage:
            result.target && result.attempts.length === 0
              ? null
              : (result.attempts.at(-1)?.error ?? 'No provider available'),
        });
      } catch (error) {
        send({
          type: 'error',
          message: error instanceof Error ? error.message : 'The AI request failed.',
        });
      } finally {
        closed = true;
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'no-store, no-transform',
      'X-Accel-Buffering': 'no',
    },
  });
}
