import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/api/auth-guard';

export const dynamic = 'force-dynamic';

export async function GET() {
  const guard = await requireUser();
  if (!guard.ok) return guard.response;

  const { data, error } = await guard.supabase
    .from('ai_usage_logs')
    .select('id, provider, model, task, prompt_tokens, completion_tokens, total_tokens, latency_ms, status, error_message, created_at')
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) {
    return NextResponse.json({ error: { code: 'server_error', message: error.message } }, { status: 500 });
  }

  return NextResponse.json({ entries: data ?? [] });
}