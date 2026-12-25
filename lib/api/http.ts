import { NextResponse } from 'next/server';
import type { ZodError } from 'zod';

export type ErrorCode =
  | 'unauthenticated'
  | 'forbidden'
  | 'bad_request'
  | 'not_configured'
  | 'rate_limited'
  | 'provider_error'
  | 'server_error';

export function jsonError(
  status: number,
  code: ErrorCode,
  message: string,
  extra?: Record<string, unknown>,
): NextResponse {
  return NextResponse.json({ error: { code, message, ...extra } }, { status });
}

export function validationError(error: ZodError): NextResponse {
  return NextResponse.json(
    {
      error: {
        code: 'bad_request',
        message: 'The request body is not valid.',
        issues: error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      },
    },
    { status: 400 },
  );
}

/** Reads JSON without throwing on malformed input. */
export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}
