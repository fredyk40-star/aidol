import { describe, expect, it, vi } from 'vitest';
import {
  buildRoutePlan,
  parseFallbackChain,
  parseTaskRouting,
  streamRouted,
} from '@/lib/ai/router';
import { AIError, type AIAdapter, type ProviderId, type StreamEvent } from '@/lib/ai/types';

function fakeAdapter(
  provider: ProviderId,
  behaviour: 'ok' | 'fail' | 'partial',
  text = 'hello',
): AIAdapter {
  return {
    provider,
    defaultModel: 'test-model',
    models: [{ id: 'test-model', label: 'Test' }],
    async *stream(): AsyncGenerator<StreamEvent> {
      if (behaviour === 'fail') {
        throw new AIError(provider, 'provider down', { status: 500, retryable: true });
      }
      if (behaviour === 'partial') {
        yield { type: 'text', text: 'half' };
        throw new AIError(provider, 'stream cut');
      }
      yield { type: 'text', text };
      yield { type: 'usage', inputTokens: 1, outputTokens: 2 };
      yield { type: 'done', reason: 'stop' };
    },
  };
}

describe('parseTaskRouting', () => {
  it('reads valid task routes', () => {
    const routing = parseTaskRouting('tutor=gemini:gemini-2.5-flash,writing=openai:gpt-4o-mini');
    expect(routing.tutor).toEqual({ provider: 'gemini', model: 'gemini-2.5-flash' });
    expect(routing.writing).toEqual({ provider: 'openai', model: 'gpt-4o-mini' });
  });

  it('ignores unknown providers instead of throwing', () => {
    const routing = parseTaskRouting('tutor=nope:model-x');
    expect(routing.tutor).toBeUndefined();
  });

  it('fills the default model when the model part is empty', () => {
    const routing = parseTaskRouting('grammar=gemini');
    expect(routing.grammar?.provider).toBe('gemini');
    expect(routing.grammar?.model.length).toBeGreaterThan(0);
  });
});

describe('parseFallbackChain', () => {
  it('keeps order and removes duplicates', () => {
    expect(parseFallbackChain('openai, anthropic,openai,bad')).toEqual(['openai', 'anthropic']);
  });

  it('returns an empty list for empty input', () => {
    expect(parseFallbackChain(undefined)).toEqual([]);
  });
});

describe('buildRoutePlan', () => {
  it('puts the task route first, then the default, then fallbacks', () => {
    const plan = buildRoutePlan({
      task: 'writing',
      routing: { writing: { provider: 'anthropic', model: 'claude' } },
      defaultProvider: 'gemini',
      defaultModel: 'gemini-2.5-flash',
      fallback: ['openai'],
    });

    expect(plan).toEqual([
      { provider: 'anthropic', model: 'claude' },
      { provider: 'gemini', model: 'gemini-2.5-flash' },
      { provider: 'openai', model: expect.any(String) },
    ]);
  });

  it('skips an invalid default provider', () => {
    const plan = buildRoutePlan({
      routing: {},
      defaultProvider: 'unknown',
      defaultModel: 'x',
      fallback: [],
    });
    expect(plan).toEqual([]);
  });
});

describe('streamRouted', () => {
  it('falls back to the next provider when the first one fails', async () => {
    const events: StreamEvent[] = [];
    const result = await streamRouted({
      plan: [
        { provider: 'gemini', model: 'a' },
        { provider: 'openai', model: 'b' },
      ],
      adapters: {
        gemini: fakeAdapter('gemini', 'fail'),
        openai: fakeAdapter('openai', 'ok', 'answer'),
      },
      messages: [{ role: 'user', content: 'hi' }],
      onEvent: (event) => events.push(event),
    });

    expect(result.target).toEqual({ provider: 'openai', model: 'b' });
    expect(result.text).toBe('answer');
    expect(result.attempts).toHaveLength(1);
    expect(events.some((event) => event.type === 'text')).toBe(true);
  });

  it('does not switch provider after text has been sent', async () => {
    const onEvent = vi.fn();
    const result = await streamRouted({
      plan: [
        { provider: 'gemini', model: 'a' },
        { provider: 'openai', model: 'b' },
      ],
      adapters: {
        gemini: fakeAdapter('gemini', 'partial'),
        openai: fakeAdapter('openai', 'ok', 'should not appear'),
      },
      messages: [{ role: 'user', content: 'hi' }],
      onEvent,
    });

    expect(result.target?.provider).toBe('gemini');
    expect(result.text).toBe('half');
    expect(result.attempts[0]?.error).toContain('stream cut');
  });

  it('reports no target when every provider is missing', async () => {
    const result = await streamRouted({
      plan: [{ provider: 'anthropic', model: 'a' }],
      adapters: {},
      messages: [{ role: 'user', content: 'hi' }],
      onEvent: () => {},
    });

    expect(result.target).toBeNull();
    expect(result.attempts[0]?.error).toContain('not configured');
  });
});
