import { AIError, type AIAdapter, type CompletionRequest, type ProviderId, type StreamEvent } from '@/lib/ai/types';
import { parseSSE, safeJsonParse } from '@/lib/ai/sse';

interface OpenAIChunk {
  choices?: { delta?: { content?: string | null }; finish_reason?: string | null }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number };
}

export interface OpenAICompatibleConfig {
  apiKey: string;
  baseUrl: string;
  provider: Extract<ProviderId, 'openai' | 'openrouter'>;
  models: readonly { id: string; label: string }[];
  defaultModel: string;
  extraHeaders?: Record<string, string>;
  fetchImpl?: typeof fetch;
}

/**
 * OpenAI-compatible chat completions adapter. OpenRouter uses the same wire
 * format, so both providers share this code with a different base URL.
 */
export function createOpenAICompatibleAdapter(config: OpenAICompatibleConfig): AIAdapter {
  const doFetch = config.fetchImpl ?? fetch;

  return {
    provider: config.provider,
    defaultModel: config.defaultModel,
    models: config.models,

    async *stream(request: CompletionRequest): AsyncGenerator<StreamEvent, void, unknown> {
      let response: Response;

      try {
        response = await doFetch(`${config.baseUrl}/chat/completions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${config.apiKey}`,
            ...config.extraHeaders,
          },
          body: JSON.stringify({
            model: request.model || config.defaultModel,
            messages: request.messages,
            temperature: request.temperature ?? 0.7,
            max_tokens: request.maxTokens ?? 1024,
            stream: true,
          }),
          signal: request.signal,
        });
      } catch (error) {
        throw new AIError(
          config.provider,
          error instanceof Error ? error.message : 'Network request failed',
          { retryable: true },
        );
      }

      if (!response.ok || !response.body) {
        const detail = await safeText(response);
        throw new AIError(config.provider, detail || `Provider returned ${response.status}`, {
          status: response.status,
          retryable: response.status === 429 || response.status >= 500,
        });
      }

      let finishReason = 'stop';

      for await (const payload of parseSSE(response.body)) {
        if (payload === '[DONE]') break;
        const chunk = safeJsonParse(payload) as OpenAIChunk | null;
        if (!chunk) continue;

        const choice = chunk.choices?.[0];
        const text = choice?.delta?.content;
        if (typeof text === 'string' && text.length > 0) {
          yield { type: 'text', text };
        }
        if (choice?.finish_reason) finishReason = choice.finish_reason;
        if (chunk.usage) {
          yield {
            type: 'usage',
            inputTokens: chunk.usage.prompt_tokens ?? null,
            outputTokens: chunk.usage.completion_tokens ?? null,
          };
        }
      }

      yield { type: 'done', reason: finishReason };
    },
  };
}

async function safeText(response: Response): Promise<string> {
  try {
    return (await response.text()).slice(0, 500);
  } catch {
    return '';
  }
}
