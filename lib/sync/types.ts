import { z } from 'zod';
import { GENERIC_ENTITIES } from '@/lib/sync/entities';

export const SYNC_ENTITIES = ['note', 'progress', 'practice', ...GENERIC_ENTITIES] as const;
export type SyncEntity = (typeof SYNC_ENTITIES)[number];
export const SYNC_ACTIONS = ['create', 'update', 'delete'] as const;

const isoString = z.string().max(40);

// ---------------------------------------------------------------------------
// Remote records (server -> client)
// ---------------------------------------------------------------------------

export const remoteNoteSchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  body: z.string(),
  tags: z.array(z.string()),
  pinned: z.boolean(),
  archivedAt: z.string().nullable(),
  deletedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  version: z.number().int().nonnegative(),
});
export type RemoteNote = z.infer<typeof remoteNoteSchema>;

export const remoteProgressSchema = z.object({
  id: z.string().uuid(),
  skill: z.string(),
  title: z.string(),
  completedUnits: z.number().int().nonnegative(),
  totalUnits: z.number().int().nonnegative(),
  percent: z.number().int().min(0).max(100),
  lastStudiedAt: z.string().nullable(),
  deletedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  version: z.number().int().nonnegative(),
});
export type RemoteProgress = z.infer<typeof remoteProgressSchema>;

export const remotePracticeSchema = z.object({
  id: z.string().uuid(),
  kind: z.string(),
  title: z.string(),
  durationMinutes: z.number().int().nonnegative().nullable(),
  score: z.number().min(0).max(100).nullable(),
  notes: z.string(),
  performedAt: z.string(),
  deletedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  version: z.number().int().nonnegative(),
});
export type RemotePractice = z.infer<typeof remotePracticeSchema>;

/** Generic remote row: entity-specific fields are validated on the server by each definition. */
export const genericRemoteSchema = z
  .object({
    id: z.string().uuid(),
    deletedAt: isoString.nullable(),
    createdAt: isoString,
    updatedAt: isoString,
    version: z.number().int().nonnegative(),
  })
  .passthrough();
export type GenericRemoteRecord = z.infer<typeof genericRemoteSchema>;

export const remoteRecordSchema = z.union([
  remoteNoteSchema,
  remoteProgressSchema,
  remotePracticeSchema,
  genericRemoteSchema,
]);
export type RemoteRecord = z.infer<typeof remoteRecordSchema>;

// ---------------------------------------------------------------------------
// Push payloads (client -> server)
// ---------------------------------------------------------------------------

export const notePayloadSchema = z.object({
  id: z.string().uuid(),
  title: z.string().max(300),
  body: z.string().max(100_000),
  tags: z.array(z.string().max(40)).max(30),
  pinned: z.boolean(),
  archivedAt: isoString.nullable(),
  deletedAt: isoString.nullable(),
  createdAt: isoString,
  updatedAt: isoString,
});

export const progressPayloadSchema = z.object({
  id: z.string().uuid(),
  skill: z.string().min(1).max(40),
  title: z.string().max(200),
  completedUnits: z.number().int().nonnegative().max(1_000_000),
  totalUnits: z.number().int().nonnegative().max(1_000_000),
  percent: z.number().int().min(0).max(100),
  lastStudiedAt: isoString.nullable(),
  deletedAt: isoString.nullable(),
  createdAt: isoString,
  updatedAt: isoString,
});

export const practicePayloadSchema = z.object({
  id: z.string().uuid(),
  kind: z.string().min(1).max(32),
  title: z.string().max(200),
  durationMinutes: z.number().int().nonnegative().max(1440).nullable(),
  score: z.number().min(0).max(100).nullable(),
  notes: z.string().max(5000),
  performedAt: isoString,
  deletedAt: isoString.nullable(),
  createdAt: isoString,
  updatedAt: isoString,
});

const operationBase = {
  id: z.string().uuid(),
  entityId: z.string().uuid(),
  action: z.enum(SYNC_ACTIONS),
  baseServerUpdatedAt: z.string().nullable(),
  baseServerVersion: z.number().int().nonnegative().nullable(),
};

export const pushOperationSchema = z.discriminatedUnion('entity', [
  z.object({
    ...operationBase,
    entity: z.literal('note'),
    payload: notePayloadSchema.nullable(),
  }),
  z.object({
    ...operationBase,
    entity: z.literal('progress'),
    payload: progressPayloadSchema.nullable(),
  }),
  z.object({
    ...operationBase,
    entity: z.literal('practice'),
    payload: practicePayloadSchema.nullable(),
  }),
  z.object({
    ...operationBase,
    entity: z.enum(GENERIC_ENTITIES),
    payload: z.record(z.string(), z.unknown()).nullable(),
  }),
]);
export type PushOperation = z.infer<typeof pushOperationSchema>;

export const pushRequestSchema = z.object({
  deviceId: z.string().min(8).max(128),
  operations: z.array(pushOperationSchema).min(1),
});
export type PushRequest = z.infer<typeof pushRequestSchema>;

export const pushResultSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(['applied', 'duplicate', 'conflict', 'rejected']),
  message: z.string().optional(),
  serverUpdatedAt: z.string().optional(),
  record: remoteRecordSchema.nullable().optional(),
});
export type PushResult = z.infer<typeof pushResultSchema>;

export const pushResponseSchema = z.object({
  results: z.array(pushResultSchema),
});
export type PushResponse = z.infer<typeof pushResponseSchema>;

export const pullResponseSchema = z.object({
  notes: z.array(remoteNoteSchema).optional(),
  progress: z.array(remoteProgressSchema).optional(),
  practice: z.array(remotePracticeSchema).optional(),
  generic: z
    .array(
      z.object({
        entity: z.enum(GENERIC_ENTITIES),
        data: genericRemoteSchema,
      }),
    )
    .optional(),
  cursor: z.string(),
  hasMore: z.boolean(),
});
export type PullResponse = z.infer<typeof pullResponseSchema>;

export const pullQuerySchema = z.object({
  since: z.string().datetime().optional(),
});
