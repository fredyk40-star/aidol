import { z } from 'zod';

export const SYNC_ENTITY = 'note' as const;
export const SYNC_ACTIONS = ['create', 'update', 'delete'] as const;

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

export const pushOperationSchema = z.object({
  id: z.string().uuid(),
  entity: z.literal(SYNC_ENTITY),
  entityId: z.string().uuid(),
  action: z.enum(SYNC_ACTIONS),
  payload: z
    .object({
      id: z.string().uuid(),
      title: z.string().max(300),
      body: z.string().max(100_000),
      tags: z.array(z.string().max(40)).max(30),
      pinned: z.boolean(),
      archivedAt: z.string().max(40).nullable(),
      deletedAt: z.string().max(40).nullable(),
      createdAt: z.string().max(40),
      updatedAt: z.string().max(40),
    })
    .nullable(),
  baseServerUpdatedAt: z.string().nullable(),
  baseServerVersion: z.number().int().nonnegative().nullable(),
});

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
  record: remoteNoteSchema.nullable().optional(),
});

export type PushResult = z.infer<typeof pushResultSchema>;

export const pushResponseSchema = z.object({
  results: z.array(pushResultSchema),
});

export type PushResponse = z.infer<typeof pushResponseSchema>;

export const pullResponseSchema = z.object({
  notes: z.array(remoteNoteSchema),
  cursor: z.string(),
  hasMore: z.boolean(),
});

export type PullResponse = z.infer<typeof pullResponseSchema>;

export const pullQuerySchema = z.object({
  since: z.string().datetime().optional(),
});
