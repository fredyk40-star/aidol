import { AIError, type AIAdapter, type CompletionRequest, type StreamEvent } from '@/lib/ai/types';
import { parseSSE, safeJsonParse } from '@/lib/ai/sse';

interface GeminiChunk {
  candidates?: {
    content?: { parts?: { text?: string }[] };
    finishReason?: string;
  }[];
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
  error?: { message?: string };
}

export interface GeminiConfig {
  apiKey: string;
  baseUrl?: string;
  models: readonly { id: string; label: string }[];
  defaultModel: string;
  fetchImpl?: typeof fetch;
}

export function createGeminiAdapter(config: GeminiConfig): AIAdapter {
  const doFetch = config.fetchImpl ?? fetch;
  const baseUrl = config.baseUrl ?? 'https://generativelanguage.googleapis.com/v1beta';

  return {
    provider: 'gemini',
    defaultModel: config.defaultModel,
    models: config.models,

    async *stream(request: CompletionRequest): AsyncGenerator<StreamEvent, void, unknown> {
      const model = (request.model || config.defaultModel).replace(/^models\//, '');

      const systemText = request.messages
        .filter((message) => message.role === 'system')
        .map((message) => message.content)
        .join('\n\n');

      const contents = request.messages
        .filter((message) => message.role !== 'system')
        .map((message) => ({
          role: message.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: message.content }],
        }));

      let response: Response;
      try {
        response = await doFetch(
          `${baseUrl}/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': config.apiKey,
            },
            body: JSON.stringify({
              contents,
              systemInstruction: systemText.length > 0 ? { parts: [{ text: systemText }] } : undefined,
              generationConfig: {
                temperature: request.temperature ?? 0.7,
                maxOutputTokens: request.maxTokens ?? 1024,
              },
            }),
            signal: request.signal,
          },
        );
      } catch (error) {
        throw new AIError(
          'gemini',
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
        throw new AIError('gemini', detail || `Provider returned ${response.status}`, {
          status: response.status,
          retryable: response.status === 429 || response.status >= 500,
        });
      }

      let finishReason = 'stop';

      for await (const payload of parseSSE(response.body)) {
        const chunk = safeJsonParse(payload) as GeminiChunk | null;
        if (!chunk) continue;

        if (chunk.error?.message) {
          throw new AIError('gemini', chunk.error.message);
        }

        const candidate = chunk.candidates?.[0];
        for (const part of candidate?.content?.parts ?? []) {
          if (typeof part.text === 'string' && part.text.length > 0) {
            yield { type: 'text', text: part.text };
          }
        }

        if (chunk.usageMetadata) {
          yield {
            type: 'usage',
            inputTokens: chunk.usageMetadata.promptTokenCount ?? null,
            outputTokens: chunk.usageMetadata.candidatesTokenCount ?? null,
          };
        }

        if (candidate?.finishReason) finishReason = candidate.finishReason;
      }

      yield { type: 'done', reason: finishReason };
    },
  };
}
