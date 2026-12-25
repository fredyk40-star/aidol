import 'server-only';
import { z } from 'zod';

/**
 * Server-only environment. Import from Route Handlers and Server Components.
 * Every value is optional so that a missing key disables a feature instead of
 * crashing the whole server.
 */
const serverSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().optional(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional(),

  GEMINI_API_KEY: z.string().optional(),
  OPENAI_API_KEY: z.string().optional(),
  ANTHROPIC_API_KEY: z.string().optional(),
  OPENROUTER_API_KEY: z.string().optional(),
  OPENROUTER_SITE_URL: z.string().optional(),
  OPENROUTER_APP_NAME: z.string().optional(),

  AI_DEFAULT_PROVIDER: z.string().optional(),
  AI_DEFAULT_MODEL: z.string().optional(),
  AI_FALLBACK_CHAIN: z.string().optional(),
  AI_TASK_ROUTING: z.string().optional(),

  AI_RATE_LIMIT_MAX: z.string().optional(),
  AI_RATE_LIMIT_WINDOW_SECONDS: z.string().optional(),

  SYNC_MAX_BATCH: z.string().optional(),
});

let cached: z.infer<typeof serverSchema> | null = null;

export function serverEnv(): z.infer<typeof serverSchema> {
  if (cached) return cached;
  cached = serverSchema.parse(process.env);
  return cached;
}

function positiveInt(raw: string | undefined, fallback: number): number {
  const value = Number.parseInt(raw ?? '', 10);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

export function rateLimitConfig(): { max: number; windowSeconds: number } {
  const env = serverEnv();
  return {
    max: positiveInt(env.AI_RATE_LIMIT_MAX, 20),
    windowSeconds: positiveInt(env.AI_RATE_LIMIT_WINDOW_SECONDS, 60),
  };
}

export function syncMaxBatch(): number {
  return positiveInt(serverEnv().SYNC_MAX_BATCH, 100);
}

export const PROVIDER_KEY_ENV = {
  gemini: 'GEMINI_API_KEY',
  openai: 'OPENAI_API_KEY',
  anthropic: 'ANTHROPIC_API_KEY',
  openrouter: 'OPENROUTER_API_KEY',
} as const;
