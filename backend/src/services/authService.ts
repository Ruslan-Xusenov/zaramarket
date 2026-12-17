import { env } from '../config/env';
import { DbClient, getDb, withTransaction } from '../db/database';
import { badRequest, conflict, forbidden, unauthorized } from '../utils/errors';
import {
  generateId,
  hashPassword,
  hashToken,
  normalizePhone,
  signAccessToken,
  signRefreshToken,
  UserRole,
  verifyPassword,
  verifyRefreshToken,
} from '../utils/security';

export interface PublicUserDto {
  id: string;
  fullName: string;
  phone: string;
  email: string | null;
  role: UserRole;
  createdAt: string;
}

export interface AuthTokensDto {
  accessToken: string;
  refreshToken: string;
  user: PublicUserDto;
}

interface UserRow {
  id: string;
  full_name: string;
  phone: string;
  email: string | null;
  password_hash: string;
  role: UserRole;
  is_active: number;
  created_at: string;
}

function mapUserRow(row: UserRow): PublicUserDto {
  return {
    id: row.id,
    fullName: row.full_name,
    phone: row.phone,
    email: row.email,
    role: row.role,
    createdAt: row.created_at,
  };
}

async function issueTokensForUser(
  user: UserRow,
  dbClient: DbClient = getDb()
): Promise<AuthTokensDto> {
  const refreshId = generateId();
  const accessToken = signAccessToken({
    sub: user.id,
    role: user.role,
    phone: user.phone,
  });
  const refreshToken = signRefreshToken(user.id, refreshId);
  const expiresAt = new Date(
    Date.now() + env.jwtRefreshTtlDays * 24 * 60 * 60 * 1000
  ).toISOString();

  await dbClient.run(
    `INSERT INTO refresh_tokens (id, user_id, token_hash, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?)`,
    refreshId,
    user.id,
    hashToken(refreshToken),
    expiresAt,
    new Date().toISOString()
  );

  return {
    accessToken,
    refreshToken,
    user: mapUserRow(user),
  };
}

export async function registerUser(input: {
  fullName: string;
  phone: string;
  email?: string;
  password: string;
}): Promise<AuthTokensDto> {
  const db = getDb();
  const normalizedPhone = normalizePhone(input.phone);
  const email =
    input.email && input.email.trim().length > 0
      ? input.email.trim().toLowerCase()
      : null;

  if (normalizedPhone.length < 10) {
    throw badRequest('Telefon raqami noto‘g‘ri formatda');
  }

  const existingPhone = await db.get<{ id: string }>(
    'SELECT id FROM users WHERE phone = ?',
    normalizedPhone
  );
  if (existingPhone) {
    throw conflict('Bu telefon raqami allaqachon ro‘yxatdan o‘tgan');
  }

  if (email) {
    const existingEmail = await db.get<{ id: string }>(
      'SELECT id FROM users WHERE email = ?',
      email
    );
    if (existingEmail) {
      throw conflict('Bu email manzili allaqachon ro‘yxatdan o‘tgan');
    }
  }

  const passwordHash = await hashPassword(input.password);
  const now = new Date().toISOString();
  const userId = generateId();

  // Security: Public registration ALWAYS creates standard 'USER' role.
  const userRow: UserRow = {
    id: userId,
    full_name: input.fullName.trim(),
    phone: normalizedPhone,
    email,
    password_hash: passwordHash,
    role: 'USER',
    is_active: 1,
    created_at: now,
  };

  await db.run(
    `INSERT INTO users (id, full_name, phone, email, password_hash, role, is_active, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`,
    userRow.id,
    userRow.full_name,
    userRow.phone,
    userRow.email,
    userRow.password_hash,
    userRow.role,
    now,
    now
  );

  return issueTokensForUser(userRow, db);
}

export async function loginUser(input: {
  phone: string;
  password: string;
}): Promise<AuthTokensDto> {
  const db = getDb();
  const rawIdentifier = input.phone.trim();
  const isEmail = rawIdentifier.includes('@');
  const identifier = isEmail
    ? rawIdentifier.toLowerCase()
    : normalizePhone(rawIdentifier);

  const row = await db.get<UserRow>(
    isEmail
      ? `SELECT id, full_name, phone, email, password_hash, role, is_active, created_at
         FROM users WHERE email = ?`
      : `SELECT id, full_name, phone, email, password_hash, role, is_active, created_at
         FROM users WHERE phone = ?`,
    identifier
  );

  if (!row) {
    throw unauthorized('Telefon/email yoki parol noto‘g‘ri', 'INVALID_CREDENTIALS');
  }

  if (row.is_active !== 1) {
    throw unauthorized('Hisobingiz vaqtincha bloklangan', 'ACCOUNT_DISABLED');
  }

  const valid = await verifyPassword(input.password, row.password_hash);
  if (!valid) {
    throw unauthorized('Telefon/email yoki parol noto‘g‘ri', 'INVALID_CREDENTIALS');
  }

  return issueTokensForUser(row, db);
}

export async function rotateRefreshToken(
  refreshToken: string
): Promise<AuthTokensDto> {
  const payload = verifyRefreshToken(refreshToken);
  if (!payload) {
    throw unauthorized('Yangilash tokeni yaroqsiz', 'INVALID_REFRESH_TOKEN');
  }

  const db = getDb();
  const tokenHash = hashToken(refreshToken);

  const result = await withTransaction(
    db,
    async (
      tx
    ): Promise<{ ok: true; tokens: AuthTokensDto } | { ok: false; reason: 'REUSE' }> => {
      const tokenRow = await tx.get<{
        id: string;
        user_id: string;
        expires_at: string;
        revoked_at: string | null;
      }>(
        `SELECT id, user_id, expires_at, revoked_at
         FROM refresh_tokens
         WHERE token_hash = ?`,
        tokenHash
      );

      if (!tokenRow) {
        throw unauthorized('Sessiya topilmadi', 'INVALID_REFRESH_TOKEN');
      }

      // Security: Detect refresh token reuse attack and commit revocation of all active tokens for that user
      if (tokenRow.revoked_at !== null) {
        await tx.run(
          `UPDATE refresh_tokens SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL`,
          new Date().toISOString(),
          tokenRow.user_id
        );
        return { ok: false, reason: 'REUSE' };
      }

      if (new Date(tokenRow.expires_at).getTime() <= Date.now()) {
        throw unauthorized('Sessiya muddati tugagan', 'REFRESH_EXPIRED');
      }

      const userRow = await tx.get<UserRow>(
        `SELECT id, full_name, phone, email, password_hash, role, is_active, created_at
         FROM users WHERE id = ?`,
        tokenRow.user_id
      );

      if (!userRow || userRow.is_active !== 1) {
        throw unauthorized('Foydalanuvchi faol emas');
      }

      await tx.run(
        'UPDATE refresh_tokens SET revoked_at = ? WHERE id = ?',
        new Date().toISOString(),
        tokenRow.id
      );

      return { ok: true, tokens: await issueTokensForUser(userRow, tx) };
    }
  );

  if (!result.ok) {
    throw unauthorized('Sessiya xavfsizlik sababli tugatildi', 'TOKEN_REUSE_DETECTED');
  }
  return result.tokens;
}

export async function revokeRefreshToken(refreshToken: string): Promise<void> {
  const db = getDb();
  const tokenHash = hashToken(refreshToken);
  await db.run(
    `UPDATE refresh_tokens SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL`,
    new Date().toISOString(),
    tokenHash
  );
}

/**
 * Permanently delete or anonymize the authenticated user's own account
 * (Apple Guideline 5.1.1(v) & Google Play Data Deletion compliance).
 */
export async function deleteOwnAccount(
  userId: string,
  password: string
): Promise<{ ok: true; mode: 'deleted' | 'anonymized' }> {
  const db = getDb();
  const userRow = await db.get<UserRow>(
    `SELECT id, full_name, phone, email, password_hash, role, is_active, created_at
     FROM users WHERE id = ?`,
    userId
  );

  if (!userRow || userRow.is_active !== 1) {
    throw unauthorized('Foydalanuvchi topilmadi');
  }

  const valid = await verifyPassword(password, userRow.password_hash);
  if (!valid) {
    throw unauthorized('Parol noto‘g‘ri', 'INVALID_CREDENTIALS');
  }

  if (userRow.role === 'ADMIN') {
    throw forbidden('Super Admin hisobini ilova orqali o‘chirib bo‘lmaydi');
  }

  const now = new Date().toISOString();

  return withTransaction(db, async (tx) => {
    if (userRow.role === 'SELLER' || userRow.role === 'CAFE') {
      const activePartnerOrder = await tx.get<{ count: number | string }>(
        `SELECT COUNT(*) AS count
         FROM orders o
         JOIN businesses b ON b.id = o.business_id
         WHERE b.owner_id = ?
           AND o.status IN ('PENDING', 'ACCEPTED', 'PREPARING', 'DELIVERING')`,
        userId
      );
      if (Number(activePartnerOrder?.count ?? 0) > 0) {
        throw conflict(
          'Biznesingizda faol buyurtmalar bor. Avval ularni yakunlang.'
        );
      }

      const debtRow = await tx.get<{ bal: number | string }>(
        `SELECT COALESCE(SUM(l.amount), 0) AS bal
         FROM system_debt_ledger l
         JOIN businesses b ON b.id = l.business_id
         WHERE b.owner_id = ?`,
        userId
      );
      if (Number(debtRow?.bal ?? 0) > 0) {
        throw conflict(
          'Tizim qarzdorligi yopilmaguncha biznes hisobini o‘chirib bo‘lmaydi.'
        );
      }

      await tx.run(
        `UPDATE businesses
         SET owner_id = NULL, is_open = 0, updated_at = ?
         WHERE owner_id = ?`,
        now,
        userId
      );
    }

    const activeOrderRow = await tx.get<{ count: number | string }>(
      `SELECT COUNT(*) AS count
       FROM orders
       WHERE customer_id = ?
         AND status IN ('PENDING', 'ACCEPTED', 'PREPARING', 'DELIVERING')`,
      userId
    );
    if (Number(activeOrderRow?.count ?? 0) > 0) {
      throw conflict(
        'Faol buyurtmangiz yakunlanmaguncha hisobni o‘chirib bo‘lmaydi.'
      );
    }

    const ordersCountRow = await tx.get<{ count: number | string }>(
      'SELECT COUNT(*) AS count FROM orders WHERE customer_id = ?',
      userId
    );
    const ledgerCountRow = await tx.get<{ count: number | string }>(
      'SELECT COUNT(*) AS count FROM system_debt_ledger WHERE created_by = ?',
      userId
    );

    const hasProtectedHistory =
      Number(ordersCountRow?.count ?? 0) > 0 ||
      Number(ledgerCountRow?.count ?? 0) > 0;

    await tx.run('DELETE FROM refresh_tokens WHERE user_id = ?', userId);
    await tx.run('DELETE FROM push_tokens WHERE user_id = ?', userId);
    await tx.run('DELETE FROM user_addresses WHERE user_id = ?', userId);
    await tx.run('DELETE FROM order_reviews WHERE customer_id = ?', userId);
    await tx.run(
      `UPDATE support_tickets
       SET user_id = NULL, contact_phone = '', updated_at = ?
       WHERE user_id = ?`,
      now,
      userId
    );

    let mode: 'deleted' | 'anonymized' = 'deleted';
    if (!hasProtectedHistory) {
      await tx.run('DELETE FROM users WHERE id = ?', userId);
    } else {
      mode = 'anonymized';
      await tx.run(
        `UPDATE orders
         SET customer_phone = 'O‘chirilgan', delivery_address = 'O‘chirilgan'
         WHERE customer_id = ?`,
        userId
      );
      const lockedHash = await hashPassword(`${generateId()}-${generateId()}`);
      await tx.run(
        `UPDATE users
         SET full_name = 'O‘chirilgan foydalanuvchi',
             phone = ?,
             email = NULL,
             password_hash = ?,
             is_active = 0,
             updated_at = ?
         WHERE id = ?`,
        `deleted_${userId}`,
        lockedHash,
        now,
        userId
      );
    }

    await tx.run(
      `INSERT INTO audit_logs (id, actor_id, actor_role, action, entity_type, entity_id, details_json, created_at)
       VALUES (?, NULL, ?, 'ACCOUNT_DELETED', 'USER', ?, ?, ?)`,
      generateId(),
      userRow.role,
      userId,
      JSON.stringify({ mode }),
      now
    );

    return { ok: true as const, mode };
  });
}
