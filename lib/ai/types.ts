export const PROVIDER_IDS = ['gemini', 'openai', 'anthropic', 'openrouter'] as const;
export type ProviderId = (typeof PROVIDER_IDS)[number];

export const AI_TASKS = [
  'tutor',
  'grammar',
  'vocabulary',
  'reading',
  'writing',
  'speaking',
  'listening',
  'exam',
  'translation',
] as const;
export type AITask = (typeof AI_TASKS)[number];

export type ChatRole = 'system' | 'user' | 'assistant';

export interface ChatMessage {
  role: ChatRole;
  content: string;
}

export interface CompletionRequest {
  model: string;
  messages: ChatMessage[];
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
}

export type StreamEvent =
  | { type: 'text'; text: string }
  | { type: 'usage'; inputTokens: number | null; outputTokens: number | null }
  | { type: 'done'; reason: string };

export interface AIAdapter {
  readonly provider: ProviderId;
  readonly defaultModel: string;
  readonly models: readonly { id: string; label: string }[];
  stream(request: CompletionRequest): AsyncGenerator<StreamEvent, void, unknown>;
}

export class AIError extends Error {
  readonly provider: ProviderId;
  readonly status: number | null;
  readonly retryable: boolean;

  constructor(
    provider: ProviderId,
    message: string,
    options: { status?: number | null; retryable?: boolean } = {},
  ) {
    super(message);
    this.name = 'AIError';
    this.provider = provider;
    this.status = options.status ?? null;
    this.retryable = options.retryable ?? false;
  }
}
