import { env } from '../config/env';
import { getDb, withTransaction } from '../db/database';
import { AuthenticatedUser } from '../middleware/auth';
import { badRequest, notFound } from '../utils/errors';
import { sendPushToUsers } from '../utils/pushNotifications';
import { generateId } from '../utils/security';
import { notifySupportTicket } from '../utils/telegram';

export interface UserAddressDto {
  id: string;
  label: string;
  addressLine: string;
  latitude: number | null;
  longitude: number | null;
  note: string;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

export type SupportTicketStatus = 'OPEN' | 'REPLIED' | 'RESOLVED';

export interface SupportTicketDto {
  id: string;
  userId: string | null;
  senderName: string;
  orderId: string | null;
  orderNumber: string | null;
  contactPhone: string;
  subject: string;
  message: string;
  status: SupportTicketStatus;
  adminReply: string;
  createdAt: string;
  updatedAt: string;
}

interface RawAddressRow {
  id: string;
  label: string;
  address_line: string;
  latitude: number | null;
  longitude: number | null;
  note: string;
  is_default: number;
  created_at: string;
  updated_at: string;
}

function mapAddressRow(r: RawAddressRow): UserAddressDto {
  return {
    id: r.id,
    label: r.label,
    addressLine: r.address_line,
    latitude: r.latitude !== null ? Number(r.latitude) : null,
    longitude: r.longitude !== null ? Number(r.longitude) : null,
    note: r.note,
    isDefault: Number(r.is_default) === 1,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export async function listUserAddresses(
  userId: string
): Promise<UserAddressDto[]> {
  const db = getDb();
  const rows = await db.all<RawAddressRow>(
    `SELECT id, label, address_line, latitude, longitude, note, is_default, created_at, updated_at
     FROM user_addresses
     WHERE user_id = ?
     ORDER BY is_default DESC, updated_at DESC`,
    userId
  );
  return rows.map(mapAddressRow);
}

export async function createUserAddress(
  userId: string,
  input: {
    label: string;
    addressLine: string;
    latitude?: number | null;
    longitude?: number | null;
    note: string;
    isDefault: boolean;
  }
): Promise<UserAddressDto> {
  const db = getDb();
  const id = generateId();
  const now = new Date().toISOString();

  await withTransaction(db, async (tx) => {
    const existing = await tx.get<{ cnt: number }>(
      'SELECT COUNT(*) as cnt FROM user_addresses WHERE user_id = ?',
      userId
    );
    const shouldBeDefault = input.isDefault || Number(existing?.cnt ?? 0) === 0;
    if (shouldBeDefault) {
      await tx.run(
        'UPDATE user_addresses SET is_default = 0 WHERE user_id = ?',
        userId
      );
    }

    await tx.run(
      `INSERT INTO user_addresses (
        id, user_id, label, address_line, latitude, longitude, note, is_default, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      userId,
      input.label,
      input.addressLine,
      input.latitude ?? null,
      input.longitude ?? null,
      input.note,
      shouldBeDefault ? 1 : 0,
      now,
      now
    );
  });

  const row = await db.get<RawAddressRow>(
    `SELECT id, label, address_line, latitude, longitude, note, is_default, created_at, updated_at
     FROM user_addresses WHERE id = ?`,
    id
  );
  return mapAddressRow(row!);
}

export async function updateUserAddress(
  userId: string,
  addressId: string,
  input: Partial<{
    label: string;
    addressLine: string;
    latitude: number | null;
    longitude: number | null;
    note: string;
    isDefault: boolean;
  }>
): Promise<UserAddressDto> {
  const db = getDb();
  const now = new Date().toISOString();

  await withTransaction(db, async (tx) => {
    const existing = await tx.get<RawAddressRow>(
      `SELECT id, label, address_line, latitude, longitude, note, is_default, created_at, updated_at
       FROM user_addresses WHERE id = ? AND user_id = ?`,
      addressId,
      userId
    );
    if (!existing) {
      throw notFound('Manzil topilmadi');
    }

    if (input.isDefault === true) {
      await tx.run(
        'UPDATE user_addresses SET is_default = 0 WHERE user_id = ?',
        userId
      );
    }

    await tx.run(
      `UPDATE user_addresses SET
         label = ?,
         address_line = ?,
         latitude = ?,
         longitude = ?,
         note = ?,
         is_default = ?,
         updated_at = ?
       WHERE id = ? AND user_id = ?`,
      input.label ?? existing.label,
      input.addressLine ?? existing.address_line,
      input.latitude !== undefined ? input.latitude : existing.latitude,
      input.longitude !== undefined ? input.longitude : existing.longitude,
      input.note !== undefined ? input.note : existing.note,
      input.isDefault !== undefined
        ? input.isDefault
          ? 1
          : 0
        : existing.is_default,
      now,
      addressId,
      userId
    );
  });

  const updated = await db.get<RawAddressRow>(
    `SELECT id, label, address_line, latitude, longitude, note, is_default, created_at, updated_at
     FROM user_addresses WHERE id = ?`,
    addressId
  );
  return mapAddressRow(updated!);
}

export async function deleteUserAddress(
  userId: string,
  addressId: string
): Promise<void> {
  const db = getDb();
  await withTransaction(db, async (tx) => {
    const existing = await tx.get<{ id: string; is_default: number }>(
      'SELECT id, is_default FROM user_addresses WHERE id = ? AND user_id = ?',
      addressId,
      userId
    );
    if (!existing) {
      throw notFound('Manzil topilmadi');
    }
    await tx.run(
      'DELETE FROM user_addresses WHERE id = ? AND user_id = ?',
      addressId,
      userId
    );
    if (Number(existing.is_default) === 1) {
      const next = await tx.get<{ id: string }>(
        'SELECT id FROM user_addresses WHERE user_id = ? ORDER BY updated_at DESC LIMIT 1',
        userId
      );
      if (next) {
        await tx.run(
          'UPDATE user_addresses SET is_default = 1 WHERE id = ?',
          next.id
        );
      }
    }
  });
}

export async function upsertPushToken(
  userId: string,
  input: { token: string; platform: 'ios' | 'android' | 'web'; deviceName: string }
): Promise<void> {
  const db = getDb();
  const now = new Date().toISOString();
  const id = generateId();

  await db.run(
    `INSERT INTO push_tokens (id, user_id, token, platform, device_name, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(token) DO UPDATE SET
       user_id = excluded.user_id,
       platform = excluded.platform,
       device_name = excluded.device_name,
       updated_at = excluded.updated_at`,
    id,
    userId,
    input.token,
    input.platform,
    input.deviceName,
    now,
    now
  );
}

export async function removePushToken(
  userId: string,
  token: string
): Promise<void> {
  const db = getDb();
  await db.run(
    'DELETE FROM push_tokens WHERE user_id = ? AND token = ?',
    userId,
    token
  );
}

export function getSupportInfo() {
  const cleanHandle = env.support.telegramHandle.replace(/^@/, '');
  return {
    phone: env.support.phone,
    telegramHandle: env.support.telegramHandle,
    telegramUrl: `https://t.me/${cleanHandle}`,
    workingHours: env.support.workingHours,
  };
}

interface RawSupportRow {
  id: string;
  user_id: string | null;
  sender_name: string | null;
  order_id: string | null;
  order_number: string | null;
  contact_phone: string;
  subject: string;
  message: string;
  status: SupportTicketStatus;
  admin_reply: string;
  created_at: string;
  updated_at: string;
}

function mapSupportRow(r: RawSupportRow): SupportTicketDto {
  return {
    id: r.id,
    userId: r.user_id,
    senderName: r.sender_name || 'Mehmon',
    orderId: r.order_id,
    orderNumber: r.order_number,
    contactPhone: r.contact_phone,
    subject: r.subject,
    message: r.message,
    status: r.status,
    adminReply: r.admin_reply,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export async function createSupportTicket(
  actor: AuthenticatedUser | null,
  input: {
    orderId?: string | null;
    contactPhone?: string;
    subject: string;
    message: string;
  }
): Promise<SupportTicketDto> {
  const db = getDb();
  const phone = input.contactPhone?.trim() || actor?.phone || '';
  if (!phone) {
    throw badRequest('Bog‘lanish uchun telefon raqamingizni kiriting');
  }

  let resolvedOrderId: string | null = null;
  let orderNumber: string | null = null;
  if (input.orderId) {
    const orderRow = await db.get<{
      id: string;
      order_number: string;
      customer_id: string;
    }>(
      'SELECT id, order_number, customer_id FROM orders WHERE id = ?',
      input.orderId
    );
    if (!orderRow) {
      throw notFound('Bog‘langan buyurtma topilmadi');
    }
    if (actor && actor.role !== 'ADMIN' && orderRow.customer_id !== actor.id) {
      throw notFound('Buyurtma topilmadi');
    }
    resolvedOrderId = orderRow.id;
    orderNumber = orderRow.order_number;
  }

  const id = generateId();
  const now = new Date().toISOString();

  await db.run(
    `INSERT INTO support_tickets (
      id, user_id, order_id, contact_phone, subject, message, status, admin_reply, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'OPEN', '', ?, ?)`,
    id,
    actor?.id ?? null,
    resolvedOrderId,
    phone,
    input.subject,
    input.message,
    now,
    now
  );

  void notifySupportTicket({
    ticketId: id,
    senderName: actor?.fullName ?? 'Mehmon',
    contactPhone: phone,
    orderNumber,
    subject: input.subject,
    message: input.message,
  });

  const row = await db.get<RawSupportRow>(
    `SELECT t.*, u.full_name as sender_name, o.order_number
     FROM support_tickets t
     LEFT JOIN users u ON u.id = t.user_id
     LEFT JOIN orders o ON o.id = t.order_id
     WHERE t.id = ?`,
    id
  );
  return mapSupportRow(row!);
}

export async function listMySupportTickets(
  userId: string
): Promise<SupportTicketDto[]> {
  const db = getDb();
  const rows = await db.all<RawSupportRow>(
    `SELECT t.*, u.full_name as sender_name, o.order_number
     FROM support_tickets t
     LEFT JOIN users u ON u.id = t.user_id
     LEFT JOIN orders o ON o.id = t.order_id
     WHERE t.user_id = ?
     ORDER BY t.created_at DESC
     LIMIT 50`,
    userId
  );
  return rows.map(mapSupportRow);
}

export async function listAdminSupportTickets(): Promise<SupportTicketDto[]> {
  const db = getDb();
  const rows = await db.all<RawSupportRow>(
    `SELECT t.*, u.full_name as sender_name, o.order_number
     FROM support_tickets t
     LEFT JOIN users u ON u.id = t.user_id
     LEFT JOIN orders o ON o.id = t.order_id
     ORDER BY CASE t.status WHEN 'OPEN' THEN 0 WHEN 'REPLIED' THEN 1 ELSE 2 END, t.created_at DESC
     LIMIT 100`
  );
  return rows.map(mapSupportRow);
}

export async function replyAdminSupportTicket(
  admin: AuthenticatedUser,
  ticketId: string,
  input: { status?: SupportTicketStatus; adminReply?: string }
): Promise<SupportTicketDto> {
  const db = getDb();
  const existing = await db.get<RawSupportRow>(
    `SELECT t.*, u.full_name as sender_name, o.order_number
     FROM support_tickets t
     LEFT JOIN users u ON u.id = t.user_id
     LEFT JOIN orders o ON o.id = t.order_id
     WHERE t.id = ?`,
    ticketId
  );
  if (!existing) {
    throw notFound('Murojaat topilmadi');
  }

  const nextReply =
    input.adminReply !== undefined ? input.adminReply : existing.admin_reply;
  const nextStatus: SupportTicketStatus =
    input.status ?? (nextReply && existing.status === 'OPEN' ? 'REPLIED' : existing.status);
  const now = new Date().toISOString();

  await withTransaction(db, async (tx) => {
    await tx.run(
      `UPDATE support_tickets
       SET status = ?, admin_reply = ?, updated_at = ?
       WHERE id = ?`,
      nextStatus,
      nextReply,
      now,
      ticketId
    );

    await tx.run(
      `INSERT INTO audit_logs (id, actor_id, actor_role, action, entity_type, entity_id, details_json, created_at)
       VALUES (?, ?, ?, 'SUPPORT_TICKET_UPDATE', 'SUPPORT_TICKET', ?, ?, ?)`,
      generateId(),
      admin.id,
      admin.role,
      ticketId,
      JSON.stringify({ status: nextStatus }),
      now
    );
  });

  if (existing.user_id && nextReply) {
    void sendPushToUsers([existing.user_id], {
      title: '💬 Qo‘llab-quvvatlash javobi',
      body: nextReply,
      data: { type: 'SUPPORT_REPLY', ticketId },
    });
  }

  const updated = await db.get<RawSupportRow>(
    `SELECT t.*, u.full_name as sender_name, o.order_number
     FROM support_tickets t
     LEFT JOIN users u ON u.id = t.user_id
     LEFT JOIN orders o ON o.id = t.order_id
     WHERE t.id = ?`,
    ticketId
  );
  return mapSupportRow(updated!);
}
