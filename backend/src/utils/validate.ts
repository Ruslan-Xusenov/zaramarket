import { ZodType } from 'zod';
import { badRequest } from './errors';

export function parseWithSchema<T>(schema: ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    const firstIssue = result.error.issues[0];
    const msg = firstIssue
      ? `${firstIssue.path.join('.') || 'Maydon'}: ${firstIssue.message}`
      : 'Kiritilgan ma’lumotlar noto‘g‘ri';
    throw badRequest(msg, 'VALIDATION_ERROR', result.error.issues);
  }
  return result.data;
}
