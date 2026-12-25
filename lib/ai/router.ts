import { defaultModelFor } from '@/lib/ai/models';
import {
  AIError,
  PROVIDER_IDS,
  type AIAdapter,
  type AITask,
  type ChatMessage,
  type ProviderId,
  type StreamEvent,
} from '@/lib/ai/types';

export interface RouteTarget {
  provider: ProviderId;
  model: string;
}

export interface RouteAttempt {
  provider: ProviderId;
  model: string;
  error: string;
}

export function isProviderId(value: string): value is ProviderId {
  return (PROVIDER_IDS as readonly string[]).includes(value);
}

/**
 * Parses `task=provider:model,task2=provider:model`.
 * Invalid entries are ignored rather than throwing, so one typo cannot block
 * every AI request.
 */
export function parseTaskRouting(raw: string | undefined): Partial<Record<AITask, RouteTarget>> {
  const result: Partial<Record<AITask, RouteTarget>> = {};
  if (!raw) return result;

  for (const entry of raw.split(',')) {
    const [taskPart, targetPart] = entry.split('=');
    if (!taskPart || !targetPart) continue;

    const task = taskPart.trim();
    const [providerPart, modelPart] = targetPart.split(':');
    const provider = providerPart?.trim() ?? '';
    if (!isProviderId(provider)) continue;

    result[task as AITask] = {
      provider,
      model: modelPart?.trim() || defaultModelFor(provider),
    };
  }

  return result;
}

export function parseFallbackChain(raw: string | undefined): ProviderId[] {
  if (!raw) return [];
  const seen = new Set<ProviderId>();
  const chain: ProviderId[] = [];

  for (const part of raw.split(',')) {
    const provider = part.trim();
    if (isProviderId(provider) && !seen.has(provider)) {
      seen.add(provider);
      chain.push(provider);
    }
  }

  return chain;
}

/**
 * Builds the ordered list of targets to try:
 *   1. the task-specific route
 *   2. the default provider and model
 *   3. each fallback provider with its default model
 * Duplicates are removed.
 */
export function buildRoutePlan(options: {
  task?: AITask;
  routing: Partial<Record<AITask, RouteTarget>>;
  defaultProvider: string | undefined;
  defaultModel: string | undefined;
  fallback: ProviderId[];
}): RouteTarget[] {
  const plan: RouteTarget[] = [];
  const key = (target: RouteTarget) => `${target.provider}:${target.model}`;
  const seen = new Set<string>();

  const push = (target: RouteTarget | null) => {
    if (!target) return;
    const id = key(target);
    if (seen.has(id)) return;
    seen.add(id);
    plan.push(target);
  };

  if (options.task) push(options.routing[options.task] ?? null);

  const defaultProvider = options.defaultProvider?.trim() ?? '';
  if (isProviderId(defaultProvider)) {
    push({
      provider: defaultProvider,
      model: options.defaultModel?.trim() || defaultModelFor(defaultProvider),
    });
  }

  for (const provider of options.fallback) {
    push({ provider, model: defaultModelFor(provider) });
  }

  return plan;
}

export interface RoutedStreamResult {
  target: RouteTarget | null;
  usage: { inputTokens: number | null; outputTokens: number | null };
  attempts: RouteAttempt[];
  text: string;
}

function mergeUsage(
  current: RoutedStreamResult['usage'],
  event: Extract<StreamEvent, { type: 'usage' }>,
): RoutedStreamResult['usage'] {
  return {
    inputTokens: event.inputTokens ?? current.inputTokens,
    outputTokens: event.outputTokens ?? current.outputTokens,
  };
}

/**
 * Streams with ordered fallback.
 *
 * Fallback is safe only before the first token reaches the caller. Once text
 * has been emitted we finish on the current provider, because switching would
 * send a second, different answer.
 */
export async function streamRouted(options: {
  plan: RouteTarget[];
  adapters: Partial<Record<ProviderId, AIAdapter>>;
  messages: ChatMessage[];
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
  onEvent: (event: StreamEvent) => void;
  onRoute?: (target: RouteTarget) => void;
}): Promise<RoutedStreamResult> {
  const result: RoutedStreamResult = {
    target: null,
    usage: { inputTokens: null, outputTokens: null },
    attempts: [],
    text: '',
  };

  for (const target of options.plan) {
    const adapter = options.adapters[target.provider];
    if (!adapter) {
      result.attempts.push({
        provider: target.provider,
        model: target.model,
        error: 'Provider is not configured.',
      });
      continue;
    }

    let emitted = false;

    try {
      options.onRoute?.(target);

      for await (const event of adapter.stream({
        model: target.model,
        messages: options.messages,
        temperature: options.temperature,
        maxTokens: options.maxTokens,
        signal: options.signal,
      })) {
        if (event.type === 'text') {
          emitted = true;
          result.text += event.text;
        } else if (event.type === 'usage') {
          result.usage = mergeUsage(result.usage, event);
        }
        options.onEvent(event);
      }

      result.target = target;
      return result;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Provider error';

      if (emitted) {
        // Partial answer already sent: stop and report instead of restarting.
        options.onEvent({ type: 'done', reason: 'error' });
        result.target = target;
        result.attempts.push({ provider: target.provider, model: target.model, error: message });
        return result;
      }

      result.attempts.push({ provider: target.provider, model: target.model, error: message });

      const retryable = error instanceof AIError ? error.retryable : true;
      if (options.signal?.aborted) return result;
      if (!retryable) {
        // Non-retryable errors still try the next target: a different provider
        // may accept the request (for example a content policy difference).
        continue;
      }
    }
  }

  options.onEvent({ type: 'done', reason: 'error' });
  return result;
}
