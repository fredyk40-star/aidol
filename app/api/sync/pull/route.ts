import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/api/auth-guard';
import { jsonError } from '@/lib/api/http';
import {
  NOTE_COLUMNS,
  PROGRESS_COLUMNS,
  PRACTICE_COLUMNS,
  rowToRemote,
  progressRowToRemote,
  practiceRowToRemote,
  type NoteRow,
  type ProgressRow,
  type PracticeRow,
} from '@/lib/sync/server';
import {
  ENTITY_DEFINITIONS,
  GENERIC_ENTITIES,
  genericColumns,
  rowToGenericRemote,
} from '@/lib/sync/entities';
import { genericRemoteSchema, pullQuerySchema } from '@/lib/sync/types';
import type { GenericEntity } from '@/lib/sync/entities';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const PAGE_SIZE = 200;

/** Returns records changed after `since`, oldest change first. */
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
  const supabase = guard.supabase;

  const simpleQueries = [
    supabase.from('notes').select(NOTE_COLUMNS).gt('updated_at', since).order('updated_at').limit(PAGE_SIZE),
    supabase.from('learning_progress').select(PROGRESS_COLUMNS).gt('updated_at', since).order('updated_at').limit(PAGE_SIZE),
    supabase.from('practice_logs').select(PRACTICE_COLUMNS).gt('updated_at', since).order('updated_at').limit(PAGE_SIZE),
  ];
  const genericQueries = GENERIC_ENTITIES.map((entity) =>
    supabase
      .from(ENTITY_DEFINITIONS[entity].remoteTable)
      .select(genericColumns(ENTITY_DEFINITIONS[entity]))
      .gt('updated_at', since)
      .order('updated_at')
      .limit(PAGE_SIZE),
  );

  const responses = await Promise.all([...simpleQueries, ...genericQueries]);
  const failed = responses.find((response) => response.error);
  if (failed) {
    return jsonError(500, 'server_error', failed.error?.message ?? 'Could not read changes.');
  }

  const [notesResult, progressResult, practiceResult, ...genericResults] = responses;
  const notes = ((notesResult?.data ?? []) as unknown as NoteRow[]).map(rowToRemote);
  const progress = ((progressResult?.data ?? []) as unknown as ProgressRow[]).map(progressRowToRemote);
  const practice = ((practiceResult?.data ?? []) as unknown as PracticeRow[]).map(practiceRowToRemote);

  // Merge all generic pages oldest-first, capped so a single pull cannot grow unbounded.
  const genericEntries: { entity: GenericEntity; updatedAt: string; data: unknown }[] = [];
  genericResults.forEach((result, index) => {
    const entity = GENERIC_ENTITIES[index]!;
    const def = ENTITY_DEFINITIONS[entity];
    for (const row of (result.data ?? []) as unknown as Record<string, unknown>[]) {
      const data = genericRemoteSchema.parse(rowToGenericRemote(def, row));
      genericEntries.push({ entity, updatedAt: data.updatedAt, data });
    }
  });
  genericEntries.sort((a, b) => (a.updatedAt < b.updatedAt ? -1 : a.updatedAt > b.updatedAt ? 1 : 0));
  const generic = genericEntries.slice(0, PAGE_SIZE).map(({ entity, data }) => ({ entity, data }));

  const allTimestamps = [
    ...notes,
    ...progress,
    ...practice,
    ...genericEntries.slice(0, PAGE_SIZE).map((entry) => entry.data as { updatedAt: string }),
  ].map((row) => row.updatedAt);

  const cursor = allTimestamps.length > 0
    ? allTimestamps.reduce((a, b) => (a > b ? a : b))
    : since;

  const hasMore =
    notes.length === PAGE_SIZE ||
    progress.length === PAGE_SIZE ||
    practice.length === PAGE_SIZE ||
    genericEntries.length > PAGE_SIZE;

  return NextResponse.json({ notes, progress, practice, generic, cursor, hasMore });
}
