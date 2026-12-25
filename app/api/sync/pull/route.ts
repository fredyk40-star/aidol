import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/api/auth-guard';
import { jsonError } from '@/lib/api/http';
import { NOTE_COLUMNS, rowToRemote, type NoteRow } from '@/lib/sync/server';
import { pullQuerySchema } from '@/lib/sync/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const PAGE_SIZE = 200;

/** Returns notes changed after `since`, oldest change first. */
export async function GET(request: Request) {
  const guard = await requireUser();
  if (!guard.ok) return guard.response;

  const parsed = pullQuerySchema.safeParse({
    since: new URL(request.url).searchParams.get('since') ?? undefined,
  });
  if (!parsed.success) {
    return jsonError(400, 'bad_request', 'The `since` value must be an ISO date-time.');
  }

  const since = parsed.data.since ?? new Date(0).toISOString();

  const { data, error } = await guard.supabase
    .from('notes')
    .select(NOTE_COLUMNS)
    .gt('updated_at', since)
    .order('updated_at', { ascending: true })
    .limit(PAGE_SIZE);

  if (error) {
    return jsonError(500, 'server_error', 'Could not read changes.');
  }

  const rows = (data ?? []) as NoteRow[];
  const notes = rows.map(rowToRemote);
  const cursor = notes.at(-1)?.updatedAt ?? since;

  return NextResponse.json({
    notes,
    cursor,
    hasMore: rows.length === PAGE_SIZE,
  });
}
