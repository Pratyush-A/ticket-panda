import type { z } from 'zod';
import { HttpError } from './errors.js';

/** Validates input and reports problems per field, so the UI can show them next to the input. */
export function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  const fields: Record<string, string> = {};
  // Nested problems are named with dots, for example venue.city or sections.0.pricePaise.
  for (const issue of result.error.issues) fields[issue.path.join('.') || 'body'] ??= issue.message;
  throw new HttpError(400, 'Please fix the highlighted fields', fields);
}

/** Turns a URL id into a number, or answers 404 so a bad address looks like any unknown event. */
export function parseId(raw: string | undefined): number {
  if (!/^\d{1,9}$/.test(raw ?? '')) throw new HttpError(404, 'Not found');
  return Number(raw);
}
