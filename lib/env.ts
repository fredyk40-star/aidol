import { z } from 'zod';

/**
 * Public environment: safe to reference from client components.
 * Next.js inlines these at build time, so they must be written literally.
 */
const publicSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url().optional().or(z.literal('')),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1).optional().or(z.literal('')),
  NEXT_PUBLIC_APP_URL: z.string().url().optional().or(z.literal('')),
});

export type PublicEnv = {
  supabaseUrl: string | null;
  supabaseAnonKey: string | null;
  appUrl: string;
};

function readPublicEnv(): PublicEnv {
  const parsed = publicSchema.safeParse({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL ?? '',
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '',
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL ?? '',
  });

  // A malformed public env must not crash the shell. It degrades to "not configured".
  const data = parsed.success
    ? parsed.data
    : { NEXT_PUBLIC_SUPABASE_URL: '', NEXT_PUBLIC_SUPABASE_ANON_KEY: '', NEXT_PUBLIC_APP_URL: '' };

  const url = data.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? '';
  const anonKey = data.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? '';
  const appUrl = data.NEXT_PUBLIC_APP_URL?.trim() ?? '';

  return {
    supabaseUrl: url.length > 0 ? url : null,
    supabaseAnonKey: anonKey.length > 0 ? anonKey : null,
    appUrl: appUrl.length > 0 ? appUrl : 'http://localhost:3000',
  };
}

export const publicEnv: PublicEnv = readPublicEnv();

/** True when both public Supabase values are present and look usable. */
export function isSupabaseConfigured(): boolean {
  return Boolean(publicEnv.supabaseUrl && publicEnv.supabaseAnonKey);
}

/** True when public env values are present but one of them is malformed. */
export function isSupabaseMisconfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';
  const hasAny = url.trim().length > 0 || key.trim().length > 0;
  return hasAny && !isSupabaseConfigured();
}
