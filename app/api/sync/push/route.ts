import { NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { requireUser } from '@/lib/api/auth-guard';
import { jsonError, readJson, validationError } from '@/lib/api/http';
import { syncMaxBatch } from '@/lib/env/server';
import { NOTE_COLUMNS, rowToRemote, type NoteRow } from '@/lib/sync/server';
import {
  pushRequestSchema,
  type PushOperation,
  type PushResult,
} from '@/lib/sync/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function recordOperation(
  supabase: SupabaseClient,
  userId: string,
  op: PushOperation,
  result: PushResult,
): Promise<void> {
  await supabase.from('sync_operations').insert({
    user_id: userId,
    client_operation_id: op.id,
    entity: op.entity,
    entity_id: op.entityId,
    action: op.action,
    status: result.status,
    result,
  });
}

function conflictResult(op: PushOperation, current: NoteRow): PushResult {
  const remote = rowToRemote(current);
  return {
    id: op.id,
    status: 'conflict',
    message: 'The server copy changed since this edit was made.',
    serverUpdatedAt: remote.updatedAt,
    record: remote,
  };
}

async function applyOperation(
  supabase: SupabaseClient,
  userId: string,
  op: PushOperation,
): Promise<PushResult> {
  const { data: currentData, error: currentError } = await supabase
    .from('notes')
    .select(NOTE_COLUMNS)
    .eq('id', op.entityId)
    .maybeSingle();

  if (currentError) {
    return { id: op.id, status: 'rejected', message: currentError.message };
  }

  const current = currentData as NoteRow | null;
  const payload = op.payload;

  if (op.action === 'create' || (op.action === 'update' && payload && !current)) {
    if (current && op.action === 'create') {
      return conflictResult(op, current);
    }
    if (!payload) {
      return { id: op.id, status: 'rejected', message: 'A payload is required.' };
    }

    const { data, error } = await supabase
      .from('notes')
      .insert({
        id: payload.id,
        user_id: userId,
        title: payload.title,
        body: payload.body,
        tags: payload.tags,
        pinned: payload.pinned,
        archived_at: payload.archivedAt,
        deleted_at: payload.deletedAt,
        created_at: payload.createdAt,
      })
      .select(NOTE_COLUMNS)
      .single();

    if (error || !data) {
      // A unique violation means another device created the same id first.
      if (error?.code === '23505') {
        const { data: again } = await supabase
          .from('notes')
          .select(NOTE_COLUMNS)
          .eq('id', op.entityId)
          .maybeSingle();
        if (again) return conflictResult(op, again as NoteRow);
      }
      return { id: op.id, status: 'rejected', message: error?.message ?? 'Insert failed.' };
    }

    const row = data as NoteRow;
    return {
      id: op.id,
      status: 'applied',
      serverUpdatedAt: row.updated_at,
      record: rowToRemote(row),
    };
  }

  if (!current) {
    // Deleting a row that the server does not have is a successful no-op.
    return { id: op.id, status: 'applied', serverUpdatedAt: new Date().toISOString() };
  }

  const expectedVersion =
    op.baseServerVersion ?? (op.baseServerUpdatedAt ? current.version : null);

  if (expectedVersion !== null && expectedVersion !== current.version) {
    return conflictResult(op, current);
  }

  if (op.action === 'delete') {
    const { data, error } = await supabase
      .from('notes')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', op.entityId)
      .select(NOTE_COLUMNS)
      .single();

    if (error || !data) {
      return { id: op.id, status: 'rejected', message: error?.message ?? 'Delete failed.' };
    }
    const row = data as NoteRow;
    return {
      id: op.id,
      status: 'applied',
      serverUpdatedAt: row.updated_at,
      record: rowToRemote(row),
    };
  }

  if (!payload) {
    return { id: op.id, status: 'rejected', message: 'A payload is required.' };
  }

  const { data, error } = await supabase
    .from('notes')
    .update({
      title: payload.title,
      body: payload.body,
      tags: payload.tags,
      pinned: payload.pinned,
      archived_at: payload.archivedAt,
      deleted_at: payload.deletedAt,
    })
    .eq('id', op.entityId)
    .eq('version', current.version)
    .select(NOTE_COLUMNS)
    .maybeSingle();

  if (error) {
    return { id: op.id, status: 'rejected', message: error.message };
  }
  if (!data) {
    // Version moved between our read and our write: re-read and report conflict.
    const { data: latest } = await supabase
      .from('notes')
      .select(NOTE_COLUMNS)
      .eq('id', op.entityId)
      .maybeSingle();
    if (latest) return conflictResult(op, latest as NoteRow);
    return { id: op.id, status: 'rejected', message: 'The note no longer exists.' };
  }

  const row = data as NoteRow;
  return {
    id: op.id,
    status: 'applied',
    serverUpdatedAt: row.updated_at,
    record: rowToRemote(row),
  };
}

/**
 * Applies a batch of offline edits.
 * Each operation id is stored once per user, so a retried batch returns the
 * first result instead of applying the edit twice.
 */
export async function POST(request: Request) {
  const guard = await requireUser();
  if (!guard.ok) return guard.response;

  const body = await readJson(request);
  const parsed = pushRequestSchema.safeParse(body);
  if (!parsed.success) return validationError(parsed.error);

  const maxBatch = syncMaxBatch();
  if (parsed.data.operations.length > maxBatch) {
    return jsonError(400, 'bad_request', `Send at most ${maxBatch} operations per request.`);
  }

  const results: PushResult[] = [];

  for (const op of parsed.data.operations) {
    const { data: previous } = await guard.supabase
      .from('sync_operations')
      .select('result')
      .eq('client_operation_id', op.id)
      .maybeSingle();

    if (previous?.result) {
      const stored = previous.result as PushResult;
      results.push({ ...stored, status: 'duplicate' });
      continue;
    }

    const result = await applyOperation(guard.supabase, guard.user.id, op);
    results.push(result);

    await recordOperation(guard.supabase, guard.user.id, op, result);
  }

  return NextResponse.json({ results });
}
