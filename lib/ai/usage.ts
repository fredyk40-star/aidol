import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import type { AITask, ProviderId } from '@/lib/ai/types';

export interface AIUsageEntry {
  userId: string;
  provider: ProviderId | null;
  model: string | null;
  task: AITask | null;
  promptTokens: number | null;
  completionTokens: number | null;
  totalTokens: number | null;
  latencyMs: number;
  status: 'ok' | 'error' | 'fallback' | 'aborted';
  errorMessage: string | null;
}

/**
 * Writes a usage row through RLS as the signed-in user.
 * A logging failure must never break the answer, so errors are swallowed and
 * reported through the return value.
 */
export async function logAIUsage(
  supabase: SupabaseClient | null,
  entry: AIUsageEntry,
): Promise<{ persisted: boolean; error?: string }> {
  if (!supabase) return { persisted: false, error: 'Supabase is not configured.' };

  const { error } = await supabase.from('ai_usage_logs').insert({
    user_id: entry.userId,
    provider: entry.provider,
    model: entry.model,
    task: entry.task,
    prompt_tokens: entry.promptTokens,
    completion_tokens: entry.completionTokens,
    total_tokens: entry.totalTokens,
    latency_ms: entry.latencyMs,
    status: entry.status,
    error_message: entry.errorMessage,
  });

  if (error) return { persisted: false, error: error.message };
  return { persisted: true };
}
