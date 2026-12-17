import { DbClient, getDb } from '../db/database';
import { AuthenticatedUser } from '../middleware/auth';
import { badRequest, conflict, notFound } from '../utils/errors';
import { generateId } from '../utils/security';

export type DiscountType = 'PERCENT' | 'FIXED';

export interface PromoCodeDto {
  id: string;
  code: string;
  title: string;
  discountType: DiscountType;
  discountValue: number;
  minOrderAmount: number;
  maxDiscountAmount: number | null;
  usageLimit: number | null;
  usedCount: number;
  expiresAt: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface PromoEvaluationResult {
  id: string;
  code: string;
  title: string;
  discountType: DiscountType;
  discountValue: number;
  discountAmount: number;
  finalSubtotal: number;
  description: string;
}

interface RawPromoRow {
  id: string;
  code: string;
  title: string;
  discount_type: DiscountType;
  discount_value: number;
  min_order_amount: number;
  max_discount_amount: number | null;
  usage_limit: number | null;
  used_count: number;
  expires_at: string | null;
  is_active: number;
  created_at: string;
}

function mapPromoRow(r: RawPromoRow): PromoCodeDto {
  return {
    id: r.id,
    code: r.code,
    title: r.title,
    discountType: r.discount_type,
    discountValue: Number(r.discount_value),
    minOrderAmount: Number(r.min_order_amount),
    maxDiscountAmount:
      r.max_discount_amount !== null ? Number(r.max_discount_amount) : null,
    usageLimit: r.usage_limit !== null ? Number(r.usage_limit) : null,
    usedCount: Number(r.used_count),
    expiresAt: r.expires_at,
    isActive: Number(r.is_active) === 1,
    createdAt: r.created_at,
  };
}

export function normalizePromoCode(raw: string): string {
  return raw.trim().toUpperCase();
}

export async function evaluatePromoCode(
  rawCode: string,
  subtotal: number,
  dbClient: DbClient = getDb()
): Promise<PromoEvaluationResult> {
  const code = normalizePromoCode(rawCode);
  if (!code) {
    throw badRequest('Promokodni kiriting');
  }

  const row = await dbClient.get<RawPromoRow>(
    'SELECT * FROM promo_codes WHERE code = ?',
    code
  );
  if (!row || Number(row.is_active) !== 1) {
    throw badRequest('Bunday faol promokod topilmadi');
  }

  if (row.expires_at) {
    const expMs = new Date(row.expires_at).getTime();
    if (Number.isFinite(expMs) && expMs <= Date.now()) {
      throw badRequest('Ushbu promokod muddati tugagan');
    }
  }

  const minOrder = Number(row.min_order_amount);
  if (subtotal < minOrder) {
    throw badRequest(
      `Promokod kamida ${minOrder.toLocaleString('en-US').replace(/,/g, ' ')} so‘mlik buyurtmada ishlaydi`
    );
  }

  const usageLimit =
    row.usage_limit !== null ? Number(row.usage_limit) : null;
  if (usageLimit !== null && Number(row.used_count) >= usageLimit) {
    throw badRequest('Promokoddan foydalanish limiti tugagan');
  }

  const discountValue = Number(row.discount_value);
  let discountAmount =
    row.discount_type === 'PERCENT'
      ? Math.round((subtotal * discountValue) / 100)
      : discountValue;

  if (row.max_discount_amount !== null) {
    discountAmount = Math.min(discountAmount, Number(row.max_discount_amount));
  }
  discountAmount = Math.max(0, Math.min(discountAmount, subtotal));

  const desc =
    row.discount_type === 'PERCENT'
      ? `${discountValue}% chegirma`
      : `${discountValue.toLocaleString('en-US').replace(/,/g, ' ')} so‘m chegirma`;

  return {
    id: row.id,
    code: row.code,
    title: row.title || desc,
    discountType: row.discount_type,
    discountValue,
    discountAmount,
    finalSubtotal: Math.max(0, subtotal - discountAmount),
    description: desc,
  };
}

export async function listPromoCodes(): Promise<PromoCodeDto[]> {
  const db = getDb();
  const rows = await db.all<RawPromoRow>(
    'SELECT * FROM promo_codes ORDER BY created_at DESC'
  );
  return rows.map(mapPromoRow);
}

export async function createPromoCode(
  actor: AuthenticatedUser,
  input: {
    code: string;
    title: string;
    discountType: DiscountType;
    discountValue: number;
    minOrderAmount: number;
    maxDiscountAmount?: number | null;
    usageLimit?: number | null;
    expiresAt?: string | null;
    isActive: boolean;
  }
): Promise<PromoCodeDto> {
  const db = getDb();
  const code = normalizePromoCode(input.code);

  if (input.discountType === 'PERCENT' && input.discountValue > 90) {
    throw badRequest('Foizli chegirma 90% dan oshmasligi kerak');
  }

  const existing = await db.get<{ id: string }>(
    'SELECT id FROM promo_codes WHERE code = ?',
    code
  );
  if (existing) {
    throw conflict(`"${code}" promokodi allaqachon mavjud`);
  }

  const id = generateId();
  const now = new Date().toISOString();
  await db.run(
    `INSERT INTO promo_codes (
      id, code, title, discount_type, discount_value, min_order_amount,
      max_discount_amount, usage_limit, used_count, expires_at, is_active, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)`,
    id,
    code,
    input.title.trim(),
    input.discountType,
    input.discountValue,
    input.minOrderAmount,
    input.maxDiscountAmount ?? null,
    input.usageLimit ?? null,
    input.expiresAt?.trim() || null,
    input.isActive ? 1 : 0,
    now,
    now
  );

  await db.run(
    `INSERT INTO audit_logs (id, actor_id, actor_role, action, entity_type, entity_id, details_json, created_at)
     VALUES (?, ?, ?, 'CREATE_PROMO_CODE', 'PROMO_CODE', ?, ?, ?)`,
    generateId(),
    actor.id,
    actor.role,
    id,
    JSON.stringify({ code, discountType: input.discountType, discountValue: input.discountValue }),
    now
  );

  const created = await db.get<RawPromoRow>(
    'SELECT * FROM promo_codes WHERE id = ?',
    id
  );
  return mapPromoRow(created!);
}

export async function updatePromoCode(
  actor: AuthenticatedUser,
  promoId: string,
  input: Partial<{
    code: string;
    title: string;
    discountType: DiscountType;
    discountValue: number;
    minOrderAmount: number;
    maxDiscountAmount: number | null;
    usageLimit: number | null;
    expiresAt: string | null;
    isActive: boolean;
  }>
): Promise<PromoCodeDto> {
  const db = getDb();
  const existing = await db.get<RawPromoRow>(
    'SELECT * FROM promo_codes WHERE id = ?',
    promoId
  );
  if (!existing) {
    throw notFound('Promokod topilmadi');
  }

  const nextCode = input.code ? normalizePromoCode(input.code) : existing.code;
  if (nextCode !== existing.code) {
    const dup = await db.get<{ id: string }>(
      'SELECT id FROM promo_codes WHERE code = ? AND id != ?',
      nextCode,
      promoId
    );
    if (dup) throw conflict(`"${nextCode}" promokodi allaqachon mavjud`);
  }

  const nextType = input.discountType ?? existing.discount_type;
  const nextVal = input.discountValue ?? Number(existing.discount_value);
  if (nextType === 'PERCENT' && nextVal > 90) {
    throw badRequest('Foizli chegirma 90% dan oshmasligi kerak');
  }

  const now = new Date().toISOString();
  await db.run(
    `UPDATE promo_codes
     SET code = ?, title = ?, discount_type = ?, discount_value = ?, min_order_amount = ?,
         max_discount_amount = ?, usage_limit = ?, expires_at = ?, is_active = ?, updated_at = ?
     WHERE id = ?`,
    nextCode,
    input.title?.trim() ?? existing.title,
    nextType,
    nextVal,
    input.minOrderAmount ?? Number(existing.min_order_amount),
    input.maxDiscountAmount !== undefined
      ? input.maxDiscountAmount
      : existing.max_discount_amount !== null
        ? Number(existing.max_discount_amount)
        : null,
    input.usageLimit !== undefined
      ? input.usageLimit
      : existing.usage_limit !== null
        ? Number(existing.usage_limit)
        : null,
    input.expiresAt !== undefined
      ? input.expiresAt?.trim() || null
      : existing.expires_at,
    input.isActive !== undefined
      ? input.isActive
        ? 1
        : 0
      : Number(existing.is_active),
    now,
    promoId
  );

  await db.run(
    `INSERT INTO audit_logs (id, actor_id, actor_role, action, entity_type, entity_id, details_json, created_at)
     VALUES (?, ?, ?, 'UPDATE_PROMO_CODE', 'PROMO_CODE', ?, ?, ?)`,
    generateId(),
    actor.id,
    actor.role,
    promoId,
    JSON.stringify(input),
    now
  );

  const updated = await db.get<RawPromoRow>(
    'SELECT * FROM promo_codes WHERE id = ?',
    promoId
  );
  return mapPromoRow(updated!);
}

export async function deletePromoCode(
  actor: AuthenticatedUser,
  promoId: string
): Promise<void> {
  const db = getDb();
  const res = await db.run('DELETE FROM promo_codes WHERE id = ?', promoId);
  if (res.changes === 0) {
    throw notFound('Promokod topilmadi');
  }
  await db.run(
    `INSERT INTO audit_logs (id, actor_id, actor_role, action, entity_type, entity_id, details_json, created_at)
     VALUES (?, ?, ?, 'DELETE_PROMO_CODE', 'PROMO_CODE', ?, '{}', ?)`,
    generateId(),
    actor.id,
    actor.role,
    promoId,
    new Date().toISOString()
  );
}
