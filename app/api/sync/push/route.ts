import { NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { requireUser } from '@/lib/api/auth-guard';
import { jsonError, readJson, validationError } from '@/lib/api/http';
import { syncMaxBatch } from '@/lib/env/server';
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
  genericColumns,
  isGenericEntity,
  payloadToGenericRow,
  rowToGenericRemote,
} from '@/lib/sync/entities';
import {
  genericRemoteSchema,
  pushRequestSchema,
  type PushOperation,
  type PushResult,
  type RemoteRecord,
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

function conflictResult(op: PushOperation, current: NoteRow | ProgressRow | PracticeRow | Record<string, unknown>): PushResult {
  let record: RemoteRecord;
  if (isGenericEntity(op.entity)) {
    const def = ENTITY_DEFINITIONS[op.entity];
    record = genericRemoteSchema.parse(
      rowToGenericRemote(def, current as unknown as Record<string, unknown>),
    );
  } else if (op.entity === 'note') record = rowToRemote(current as NoteRow);
  else if (op.entity === 'progress') record = progressRowToRemote(current as ProgressRow);
  else record = practiceRowToRemote(current as PracticeRow);

  return {
    id: op.id,
    status: 'conflict',
    message: 'The server copy changed since this edit was made.',
    serverUpdatedAt: record.updatedAt,
    record,
  };
}

async function applyNote(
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
  const payload = op.payload as {
    id: string;
    title: string;
    body: string;
    tags: string[];
    pinned: boolean;
    archivedAt: string | null;
    deletedAt: string | null;
    createdAt: string;
    updatedAt: string;
  } | null;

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

async function applyProgress(
  supabase: SupabaseClient,
  userId: string,
  op: PushOperation,
): Promise<PushResult> {
  const { data: currentData, error: currentError } = await supabase
    .from('learning_progress')
    .select(PROGRESS_COLUMNS)
    .eq('id', op.entityId)
    .maybeSingle();

  if (currentError) {
    return { id: op.id, status: 'rejected', message: currentError.message };
  }

  const current = currentData as ProgressRow | null;
  const payload = op.payload as {
    id: string;
    skill: string;
    title: string;
    completedUnits: number;
    totalUnits: number;
    percent: number;
    lastStudiedAt: string | null;
    deletedAt: string | null;
    createdAt: string;
    updatedAt: string;
  } | null;

  if (op.action === 'create' || (op.action === 'update' && payload && !current)) {
    if (current && op.action === 'create') {
      return conflictResult(op, current);
    }
    if (!payload) {
      return { id: op.id, status: 'rejected', message: 'A payload is required.' };
    }

    const { data, error } = await supabase
      .from('learning_progress')
      .insert({
        id: payload.id,
        user_id: userId,
        skill: payload.skill,
        title: payload.title,
        completed_units: payload.completedUnits,
        total_units: payload.totalUnits,
        percent: payload.percent,
        last_studied_at: payload.lastStudiedAt,
        deleted_at: payload.deletedAt,
        created_at: payload.createdAt,
      })
      .select(PROGRESS_COLUMNS)
      .single();

    if (error || !data) {
      if (error?.code === '23505') {
        const { data: again } = await supabase
          .from('learning_progress')
          .select(PROGRESS_COLUMNS)
          .eq('id', op.entityId)
          .maybeSingle();
        if (again) return conflictResult(op, again as ProgressRow);
      }
      return { id: op.id, status: 'rejected', message: error?.message ?? 'Insert failed.' };
    }

    const row = data as ProgressRow;
    return {
      id: op.id,
      status: 'applied',
      serverUpdatedAt: row.updated_at,
      record: progressRowToRemote(row),
    };
  }

  if (!current) {
    return { id: op.id, status: 'applied', serverUpdatedAt: new Date().toISOString() };
  }

  const expectedVersion =
    op.baseServerVersion ?? (op.baseServerUpdatedAt ? current.version : null);

  if (expectedVersion !== null && expectedVersion !== current.version) {
    return conflictResult(op, current);
  }

  if (op.action === 'delete') {
    const { data, error } = await supabase
      .from('learning_progress')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', op.entityId)
      .select(PROGRESS_COLUMNS)
      .single();

    if (error || !data) {
      return { id: op.id, status: 'rejected', message: error?.message ?? 'Delete failed.' };
    }
    const row = data as ProgressRow;
    return {
      id: op.id,
      status: 'applied',
      serverUpdatedAt: row.updated_at,
      record: progressRowToRemote(row),
    };
  }

  if (!payload) {
    return { id: op.id, status: 'rejected', message: 'A payload is required.' };
  }

  const { data, error } = await supabase
    .from('learning_progress')
    .update({
      skill: payload.skill,
      title: payload.title,
      completed_units: payload.completedUnits,
      total_units: payload.totalUnits,
      percent: payload.percent,
      last_studied_at: payload.lastStudiedAt,
      deleted_at: payload.deletedAt,
    })
    .eq('id', op.entityId)
    .eq('version', current.version)
    .select(PROGRESS_COLUMNS)
    .maybeSingle();

  if (error) {
    return { id: op.id, status: 'rejected', message: error.message };
  }
  if (!data) {
    const { data: latest } = await supabase
      .from('learning_progress')
      .select(PROGRESS_COLUMNS)
      .eq('id', op.entityId)
      .maybeSingle();
    if (latest) return conflictResult(op, latest as ProgressRow);
    return { id: op.id, status: 'rejected', message: 'The progress item no longer exists.' };
  }

  const row = data as ProgressRow;
  return {
    id: op.id,
    status: 'applied',
    serverUpdatedAt: row.updated_at,
    record: progressRowToRemote(row),
  };
}

async function applyPractice(
  supabase: SupabaseClient,
  userId: string,
  op: PushOperation,
): Promise<PushResult> {
  const { data: currentData, error: currentError } = await supabase
    .from('practice_logs')
    .select(PRACTICE_COLUMNS)
    .eq('id', op.entityId)
    .maybeSingle();

  if (currentError) {
    return { id: op.id, status: 'rejected', message: currentError.message };
  }

  const current = currentData as PracticeRow | null;
  const payload = op.payload as {
    id: string;
    kind: string;
    title: string;
    durationMinutes: number | null;
    score: number | null;
    notes: string;
    performedAt: string;
    deletedAt: string | null;
    createdAt: string;
    updatedAt: string;
  } | null;

  if (op.action === 'create' || (op.action === 'update' && payload && !current)) {
    if (current && op.action === 'create') {
      return conflictResult(op, current);
    }
    if (!payload) {
      return { id: op.id, status: 'rejected', message: 'A payload is required.' };
    }

    const { data, error } = await supabase
      .from('practice_logs')
      .insert({
        id: payload.id,
        user_id: userId,
        kind: payload.kind,
        title: payload.title,
        duration_minutes: payload.durationMinutes,
        score: payload.score,
        notes: payload.notes,
        performed_at: payload.performedAt,
        deleted_at: payload.deletedAt,
        created_at: payload.createdAt,
      })
      .select(PRACTICE_COLUMNS)
      .single();

    if (error || !data) {
      if (error?.code === '23505') {
        const { data: again } = await supabase
          .from('practice_logs')
          .select(PRACTICE_COLUMNS)
          .eq('id', op.entityId)
          .maybeSingle();
        if (again) return conflictResult(op, again as PracticeRow);
      }
      return { id: op.id, status: 'rejected', message: error?.message ?? 'Insert failed.' };
    }

    const row = data as PracticeRow;
    return {
      id: op.id,
      status: 'applied',
      serverUpdatedAt: row.updated_at,
      record: practiceRowToRemote(row),
    };
  }

  if (!current) {
    return { id: op.id, status: 'applied', serverUpdatedAt: new Date().toISOString() };
  }

  const expectedVersion =
    op.baseServerVersion ?? (op.baseServerUpdatedAt ? current.version : null);

  if (expectedVersion !== null && expectedVersion !== current.version) {
    return conflictResult(op, current);
  }

  if (op.action === 'delete') {
    const { data, error } = await supabase
      .from('practice_logs')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', op.entityId)
      .select(PRACTICE_COLUMNS)
      .single();

    if (error || !data) {
      return { id: op.id, status: 'rejected', message: error?.message ?? 'Delete failed.' };
    }
    const row = data as PracticeRow;
    return {
      id: op.id,
      status: 'applied',
      serverUpdatedAt: row.updated_at,
      record: practiceRowToRemote(row),
    };
  }

  if (!payload) {
    return { id: op.id, status: 'rejected', message: 'A payload is required.' };
  }

  const { data, error } = await supabase
    .from('practice_logs')
    .update({
      kind: payload.kind,
      title: payload.title,
      duration_minutes: payload.durationMinutes,
      score: payload.score,
      notes: payload.notes,
      performed_at: payload.performedAt,
      deleted_at: payload.deletedAt,
    })
    .eq('id', op.entityId)
    .eq('version', current.version)
    .select(PRACTICE_COLUMNS)
    .maybeSingle();

  if (error) {
    return { id: op.id, status: 'rejected', message: error.message };
  }
  if (!data) {
    const { data: latest } = await supabase
      .from('practice_logs')
      .select(PRACTICE_COLUMNS)
      .eq('id', op.entityId)
      .maybeSingle();
    if (latest) return conflictResult(op, latest as PracticeRow);
    return { id: op.id, status: 'rejected', message: 'The practice entry no longer exists.' };
  }

  const row = data as PracticeRow;
  return {
    id: op.id,
    status: 'applied',
    serverUpdatedAt: row.updated_at,
    record: practiceRowToRemote(row),
  };
}

async function applyGeneric(
  supabase: SupabaseClient,
  userId: string,
  op: PushOperation & { entity: keyof typeof ENTITY_DEFINITIONS },
): Promise<PushResult> {
  const def = ENTITY_DEFINITIONS[op.entity];
  const columns = genericColumns(def);
  const { data: currentData, error: currentError } = await supabase
    .from(def.remoteTable)
    .select(columns)
    .eq('id', op.entityId)
    .maybeSingle();

  if (currentError) {
    return { id: op.id, status: 'rejected', message: currentError.message };
  }

  const current = currentData as unknown as Record<string, unknown> | null;
  const rawPayload = op.payload;
  const parsed = rawPayload ? def.payloadSchema.safeParse(rawPayload) : null;
  const payload = parsed?.success ? parsed.data : null;

  if (op.action === 'create' || (op.action === 'update' && payload && !current)) {
    if (current && op.action === 'create') return conflictResult(op, current);
    if (!payload) {
      return {
        id: op.id,
        status: 'rejected',
        message: parsed ? 'The payload is not valid for this entity.' : 'A payload is required.',
      };
    }

    const { data, error } = await supabase
      .from(def.remoteTable)
      .insert({ ...payloadToGenericRow(def, payload, userId), created_at: payload.createdAt })
      .select(columns)
      .single();

    if (error || !data) {
      if (error?.code === '23505') {
        const { data: again } = await supabase
          .from(def.remoteTable)
          .select(columns)
          .eq('id', op.entityId)
          .maybeSingle();
        if (again) return conflictResult(op, again as unknown as Record<string, unknown>);
      }
      return { id: op.id, status: 'rejected', message: error?.message ?? 'Insert failed.' };
    }

    const row = data as unknown as Record<string, unknown>;
    return {
      id: op.id,
      status: 'applied',
      serverUpdatedAt: String(row.updated_at),
      record: genericRemoteSchema.parse(rowToGenericRemote(def, row)),
    };
  }

  if (!current) {
    return { id: op.id, status: 'applied', serverUpdatedAt: new Date().toISOString() };
  }

  const currentVersion = Number(current.version ?? 1);
  const expectedVersion =
    op.baseServerVersion ?? (op.baseServerUpdatedAt ? currentVersion : null);

  if (expectedVersion !== null && expectedVersion !== currentVersion) {
    return conflictResult(op, current);
  }

  if (op.action === 'delete') {
    const { data, error } = await supabase
      .from(def.remoteTable)
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', op.entityId)
      .select(columns)
      .single();

    if (error || !data) {
      return { id: op.id, status: 'rejected', message: error?.message ?? 'Delete failed.' };
    }
    const row = data as unknown as Record<string, unknown>;
    return {
      id: op.id,
      status: 'applied',
      serverUpdatedAt: String(row.updated_at),
      record: genericRemoteSchema.parse(rowToGenericRemote(def, row)),
    };
  }

  if (!payload) {
    return {
      id: op.id,
      status: 'rejected',
      message: parsed ? 'The payload is not valid for this entity.' : 'A payload is required.',
    };
  }

  const { data, error } = await supabase
    .from(def.remoteTable)
    .update({ ...payloadToGenericRow(def, payload, userId), deleted_at: payload.deletedAt })
    .eq('id', op.entityId)
    .eq('version', currentVersion)
    .select(columns)
    .maybeSingle();

  if (error) {
    return { id: op.id, status: 'rejected', message: error.message };
  }
  if (!data) {
    const { data: latest } = await supabase
      .from(def.remoteTable)
      .select(columns)
      .eq('id', op.entityId)
      .maybeSingle();
    if (latest) return conflictResult(op, latest as unknown as Record<string, unknown>);
    return { id: op.id, status: 'rejected', message: 'The record no longer exists.' };
  }

  const row = data as unknown as Record<string, unknown>;
  return {
    id: op.id,
    status: 'applied',
    serverUpdatedAt: String(row.updated_at),
    record: genericRemoteSchema.parse(rowToGenericRemote(def, row)),
  };
}

async function applyOperation(
  supabase: SupabaseClient,
  userId: string,
  op: PushOperation,
): Promise<PushResult> {
  if (op.entity === 'note') return applyNote(supabase, userId, op);
  if (op.entity === 'progress') return applyProgress(supabase, userId, op);
  if (op.entity === 'practice') return applyPractice(supabase, userId, op);
  return applyGeneric(supabase, userId, op as PushOperation & { entity: keyof typeof ENTITY_DEFINITIONS });
}

/** Applies a batch of offline edits. */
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
