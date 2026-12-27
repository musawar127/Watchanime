/** zod schemas for request bodies + a safe JSON body parser. */

import type { Context } from 'hono';
import { z } from 'zod';
import { AppError, badRequest } from './errors';

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
});

export const setupSchema = loginSchema.extend({
  setupKey: z.string().min(1, 'Setup key is required').max(256),
});

export const importSchema = z.object({
  anilistId: z
    .number({ invalid_type_error: 'anilistId must be a number' })
    .int()
    .positive()
    .max(10_000_000),
});

export const episodeCreateSchema = z.object({
  seasonNumber: z.number().int().min(0).max(100).default(1),
  episodeNumber: z.number().min(0).max(10_000),
  episodeType: z.enum(['EPISODE', 'OVA', 'SPECIAL', 'MOVIE']).default('EPISODE'),
  title: z.string().trim().max(300).optional().default(''),
});

export const sourceCreateSchema = z.object({
  providerName: z
    .string()
    .trim()
    .min(1, 'Provider name is required')
    .max(40)
    .regex(/^[a-zA-Z0-9][a-zA-Z0-9 _-]*$/, 'Provider name may contain letters, digits, spaces, hyphens and underscores only'),
  embedUrl: z.string().trim().min(1, 'Embed URL is required').max(2048),
});

export const sourcePatchSchema = z.object({
  isActive: z.boolean(),
});

const MAX_BODY_BYTES = 10_000;

/** Reads and validates a JSON request body against a zod schema. */
export async function parseBody<S extends z.ZodTypeAny>(c: Context, schema: S): Promise<z.infer<S>> {
  const raw = await c.req.text();
  if (raw.length > MAX_BODY_BYTES) {
    throw new AppError(413, 'BAD_REQUEST', 'Request body too large');
  }
  if (!raw) {
    throw badRequest('A JSON request body is required');
  }
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    throw badRequest('Invalid JSON body');
  }
  const result = schema.safeParse(data);
  if (!result.success) {
    const issue = result.error.issues[0];
    const path = issue?.path?.join('.');
    const message = issue?.message ?? 'Validation failed';
    throw new AppError(
      422,
      'VALIDATION_ERROR',
      path ? `${message} (${path})` : message,
    );
  }
  return result.data;
}

/** Safely clamps a query-string integer to [min, max] with a default. */
export function numberParam(
  raw: string | undefined,
  { min, max, fallback }: { min: number; max: number; fallback: number },
): number {
  const parsed = Number.parseInt(String(raw ?? ''), 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}
