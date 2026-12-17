import { FastifyReply, FastifyRequest } from 'fastify';
import { getDb } from '../db/database';
import { forbidden, unauthorized } from '../utils/errors';
import { UserRole, verifyAccessToken } from '../utils/security';

export interface AuthenticatedUser {
  id: string;
  fullName: string;
  phone: string;
  email: string | null;
  role: UserRole;
  isActive: boolean;
}

declare module 'fastify' {
  interface FastifyRequest {
    authUser?: AuthenticatedUser;
  }
}

export async function resolveOptionalAuthUser(
  request: FastifyRequest
): Promise<AuthenticatedUser | null> {
  const authHeader = request.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  const payload = verifyAccessToken(token);
  if (!payload) {
    return null;
  }

  const db = getDb();
  const row = await db.get<{
    id: string;
    full_name: string;
    phone: string;
    email: string | null;
    role: UserRole;
    is_active: number;
  }>(
    `SELECT id, full_name, phone, email, role, is_active
     FROM users
     WHERE id = ?`,
    payload.sub
  );

  if (!row || row.is_active !== 1) {
    return null;
  }

  return {
    id: row.id,
    fullName: row.full_name,
    phone: row.phone,
    email: row.email,
    role: row.role,
    isActive: row.is_active === 1,
  };
}

export async function authenticate(
  request: FastifyRequest,
  _reply: FastifyReply
): Promise<void> {
  const authHeader = request.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw unauthorized('Kirish tokeni topilmadi');
  }

  const token = authHeader.slice('Bearer '.length).trim();
  const payload = verifyAccessToken(token);
  if (!payload) {
    throw unauthorized('Token yaroqsiz yoki muddati tugagan', 'TOKEN_EXPIRED');
  }

  const resolved = await resolveOptionalAuthUser(request);
  if (!resolved) {
    throw unauthorized('Foydalanuvchi faol emas yoki topilmadi');
  }

  request.authUser = resolved;
}

export function requireRoles(...allowedRoles: UserRole[]) {
  return async function roleGuard(
    request: FastifyRequest,
    _reply: FastifyReply
  ): Promise<void> {
    if (!request.authUser) {
      throw unauthorized();
    }
    if (!allowedRoles.includes(request.authUser.role)) {
      throw forbidden('Sizning rolingiz ushbu bo‘limga kirish huquqiga ega emas');
    }
  };
}
