import { AIError, type AIAdapter, type CompletionRequest, type StreamEvent } from '@/lib/ai/types';
import { parseSSE, safeJsonParse } from '@/lib/ai/sse';

const ANTHROPIC_VERSION = '2023-06-01';

interface AnthropicEvent {
  type?: string;
  delta?: { type?: string; text?: string; stop_reason?: string };
  usage?: { input_tokens?: number; output_tokens?: number };
  message?: { usage?: { input_tokens?: number; output_tokens?: number } };
  error?: { type?: string; message?: string };
}

export interface AnthropicConfig {
  apiKey: string;
  baseUrl?: string;
  models: readonly { id: string; label: string }[];
  defaultModel: string;
  fetchImpl?: typeof fetch;
}

export function createAnthropicAdapter(config: AnthropicConfig): AIAdapter {
  const doFetch = config.fetchImpl ?? fetch;
  const baseUrl = config.baseUrl ?? 'https://api.anthropic.com/v1';

  return {
    provider: 'anthropic',
    defaultModel: config.defaultModel,
    models: config.models,

    async *stream(request: CompletionRequest): AsyncGenerator<StreamEvent, void, unknown> {
      const system = request.messages
        .filter((message) => message.role === 'system')
        .map((message) => message.content)
        .join('\n\n');

      const messages = request.messages
        .filter((message) => message.role !== 'system')
        .map((message) => ({ role: message.role, content: message.content }));

      let response: Response;
      try {
        response = await doFetch(`${baseUrl}/messages`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': config.apiKey,
            'anthropic-version': ANTHROPIC_VERSION,
          },
          body: JSON.stringify({
            model: request.model || config.defaultModel,
            system: system.length > 0 ? system : undefined,
            messages,
            max_tokens: request.maxTokens ?? 1024,
            temperature: request.temperature ?? 0.7,
            stream: true,
          }),
          signal: request.signal,
        });
      } catch (error) {
        throw new AIError(
          'anthropic',
          error instanceof Error ? error.message : 'Network request failed',
          { retryable: true },
        );
      }

      if (!response.ok || !response.body) {
        let detail = '';
        try {
          detail = (await response.text()).slice(0, 500);
        } catch {
          detail = '';
        }
        throw new AIError('anthropic', detail || `Provider returned ${response.status}`, {
          status: response.status,
          retryable: response.status === 429 || response.status >= 500,
        });
      }

      let stopReason = 'stop';

      for await (const payload of parseSSE(response.body)) {
        const event = safeJsonParse(payload) as AnthropicEvent | null;
        if (!event) continue;

        if (event.type === 'error') {
          throw new AIError('anthropic', event.error?.message ?? 'Streaming error');
        }

        if (event.type === 'message_start' && event.message?.usage) {
          yield {
            type: 'usage',
            inputTokens: event.message.usage.input_tokens ?? null,
            outputTokens: event.message.usage.output_tokens ?? null,
          };
        }

        if (event.type === 'content_block_delta' && event.delta?.text) {
          yield { type: 'text', text: event.delta.text };
        }

        if (event.type === 'message_delta') {
          if (event.delta?.stop_reason) stopReason = event.delta.stop_reason;
          if (event.usage) {
            yield {
              type: 'usage',
              inputTokens: event.usage.input_tokens ?? null,
              outputTokens: event.usage.output_tokens ?? null,
            };
          }
        }
      }

      yield { type: 'done', reason: stopReason };
    },
  };
}
