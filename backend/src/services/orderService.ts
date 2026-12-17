import { DbClient, getDb, SqlParam, withTransaction } from '../db/database';
import { AuthenticatedUser } from '../middleware/auth';
import { badRequest, conflict, forbidden, notFound } from '../utils/errors';
import { bpsToPercent, calculateCommissionAmount } from '../utils/money';
import { generateId } from '../utils/security';
import {
  notifyCustomerOrderStatusPush,
  notifyPartnerNewOrderPush,
} from '../utils/pushNotifications';
import { notifyNewOrder, notifyOrderStatusChanged } from '../utils/telegram';
import { BusinessType } from './businessService';
import { evaluatePromoCode } from './promoService';

export type OrderStatus =
  | 'PENDING'
  | 'ACCEPTED'
  | 'PREPARING'
  | 'DELIVERING'
  | 'COMPLETED'
  | 'CANCELLED';

export type PaymentMethod = 'CASH' | 'CARD_ON_DELIVERY';

export interface OrderItemDto {
  id: string;
  catalogItemId: string | null;
  itemName: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

export interface OrderReviewDto {
  rating: number;
  comment: string;
  createdAt: string;
}

export interface OrderDto {
  id: string;
  orderNumber: string;
  customerId: string;
  customerName: string;
  businessId: string;
  businessName: string;
  businessType: BusinessType;
  businessEmoji: string;
  businessPhone: string;
  businessAddress: string;
  status: OrderStatus;
  subtotal: number;
  deliveryFee: number;
  promoCode: string | null;
  discountAmount: number;
  totalAmount: number;
  commissionRateSnapshot: number;
  commissionAmount: number;
  deliveryAddress: string;
  customerPhone: string;
  scheduledFor: string | null;
  paymentMethod: PaymentMethod;
  note: string;
  cancelReason: string;
  acceptedAt: string | null;
  preparingAt: string | null;
  deliveringAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  createdAt: string;
  updatedAt: string;
  items: OrderItemDto[];
  review: OrderReviewDto | null;
}

interface RawOrderRow {
  id: string;
  order_number: string;
  customer_id: string;
  customer_name: string;
  business_id: string;
  business_name: string;
  business_type: BusinessType;
  business_emoji: string;
  business_phone: string;
  business_address: string;
  status: OrderStatus;
  subtotal: number;
  delivery_fee: number;
  promo_code: string | null;
  discount_amount: number;
  total_amount: number;
  commission_bps_snapshot: number;
  commission_amount: number;
  delivery_address: string;
  customer_phone: string;
  scheduled_for: string | null;
  payment_method: PaymentMethod;
  note: string;
  cancel_reason: string;
  accepted_at: string | null;
  preparing_at: string | null;
  delivering_at: string | null;
  completed_at: string | null;
  cancelled_at: string | null;
  created_at: string;
  updated_at: string;
}

const VALID_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ['ACCEPTED', 'CANCELLED'],
  ACCEPTED: ['PREPARING', 'DELIVERING', 'COMPLETED', 'CANCELLED'],
  PREPARING: ['DELIVERING', 'COMPLETED', 'CANCELLED'],
  DELIVERING: ['COMPLETED'],
  COMPLETED: [],
  CANCELLED: [],
};

function generateOrderNumber(): string {
  const num = Math.floor(100000 + Math.random() * 899999);
  return `ZM-${num}`;
}

export async function createOrder(
  user: AuthenticatedUser,
  input: {
    businessId: string;
    items: Array<{ catalogItemId: string; quantity: number }>;
    deliveryAddress: string;
    customerPhone?: string;
    scheduledFor?: string;
    paymentMethod: PaymentMethod;
    promoCode?: string;
    note?: string;
  }
): Promise<OrderDto> {
  const db = getDb();

  const txResult = await withTransaction(db, async (tx) => {
    const biz = await tx.get<{
      id: string;
      owner_id: string | null;
      type: BusinessType;
      name: string;
      commission_bps: number;
      delivery_fee: number;
      telegram_chat_id: string | null;
      is_open: number;
      is_active: number;
    }>(
      `SELECT id, owner_id, type, name, commission_bps, delivery_fee, telegram_chat_id, is_open, is_active
       FROM businesses WHERE id = ?`,
      input.businessId
    );

    if (!biz || Number(biz.is_active) !== 1) {
      throw notFound('Tanlangan do‘kon, kafe yoki xizmat topilmadi');
    }
    if (Number(biz.is_open) !== 1) {
      throw badRequest(`${biz.name} hozir yopiq. Keyinroq urinib ko‘ring`);
    }

    const qtyByItemId = new Map<string, number>();
    for (const entry of input.items) {
      qtyByItemId.set(
        entry.catalogItemId,
        (qtyByItemId.get(entry.catalogItemId) ?? 0) + entry.quantity
      );
    }

    let subtotal = 0;
    const preparedItems: Array<{
      catalogItemId: string;
      name: string;
      price: number;
      quantity: number;
      lineTotal: number;
      hasStock: boolean;
    }> = [];

    for (const [catalogItemId, quantity] of qtyByItemId.entries()) {
      const item = await tx.get<{
        id: string;
        business_id: string;
        name: string;
        price: number;
        stock_qty: number | null;
        is_available: number;
      }>(
        `SELECT id, business_id, name, price, stock_qty, is_available
         FROM catalog_items WHERE id = ?`,
        catalogItemId
      );

      if (!item || item.business_id !== biz.id) {
        throw badRequest('Buyurtmadagi mahsulot ushbu biznesga tegishli emas');
      }
      if (Number(item.is_available) !== 1) {
        throw badRequest(`"${item.name}" hozirda mavjud emas`);
      }

      const currentStock =
        item.stock_qty !== null ? Number(item.stock_qty) : null;
      if (currentStock !== null && currentStock < quantity) {
        throw badRequest(
          `"${item.name}" omborda yetarli emas (qoldiq: ${currentStock})`
        );
      }

      if (currentStock !== null) {
        const res = await tx.run(
          `UPDATE catalog_items
           SET stock_qty = stock_qty - ?, updated_at = ?
           WHERE id = ? AND stock_qty >= ?`,
          quantity,
          new Date().toISOString(),
          item.id,
          quantity
        );
        if (res.changes === 0) {
          throw badRequest(`"${item.name}" omborda tugab qoldi`);
        }
      }

      const unitPrice = Number(item.price);
      const lineTotal = unitPrice * quantity;
      subtotal += lineTotal;
      preparedItems.push({
        catalogItemId: item.id,
        name: item.name,
        price: unitPrice,
        quantity,
        lineTotal,
        hasStock: currentStock !== null,
      });
    }

    let appliedPromoCode: string | null = null;
    let discountAmount = 0;
    const now = new Date().toISOString();

    if (input.promoCode && input.promoCode.trim().length > 0) {
      const evalRes = await evaluatePromoCode(input.promoCode, subtotal, tx);
      const incRes = await tx.run(
        `UPDATE promo_codes
         SET used_count = used_count + 1, updated_at = ?
         WHERE id = ? AND is_active = 1 AND (usage_limit IS NULL OR used_count < usage_limit)`,
        now,
        evalRes.id
      );
      if (incRes.changes === 0) {
        throw badRequest('Promokoddan foydalanish limiti tugagan');
      }
      appliedPromoCode = evalRes.code;
      discountAmount = evalRes.discountAmount;
    }

    const commissionBps = Number(biz.commission_bps);
    const deliveryFee = Number(biz.delivery_fee);
    const discountedSubtotal = Math.max(0, subtotal - discountAmount);
    const commissionAmount = calculateCommissionAmount(
      discountedSubtotal,
      commissionBps
    );
    const totalAmount = discountedSubtotal + deliveryFee;
    const newOrderId = generateId();
    const orderNumber = generateOrderNumber();

    await tx.run(
      `INSERT INTO orders (
        id, order_number, customer_id, business_id, business_type, status,
        subtotal, delivery_fee, promo_code, discount_amount, total_amount, commission_bps_snapshot, commission_amount,
        delivery_address, customer_phone, scheduled_for, payment_method, note, cancel_reason,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, 'PENDING', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?)`,
      newOrderId,
      orderNumber,
      user.id,
      biz.id,
      biz.type,
      subtotal,
      deliveryFee,
      appliedPromoCode,
      discountAmount,
      totalAmount,
      commissionBps,
      commissionAmount,
      input.deliveryAddress.trim(),
      input.customerPhone?.trim() || user.phone,
      input.scheduledFor?.trim() || null,
      input.paymentMethod,
      input.note?.trim() || '',
      now,
      now
    );

    for (const pi of preparedItems) {
      await tx.run(
        `INSERT INTO order_items (id, order_id, catalog_item_id, item_name, unit_price, quantity, line_total)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        generateId(),
        newOrderId,
        pi.catalogItemId,
        pi.name,
        pi.price,
        pi.quantity,
        pi.lineTotal
      );
    }

    return {
      orderId: newOrderId,
      businessOwnerId: biz.owner_id,
      businessTelegramChatId: biz.telegram_chat_id,
    };
  });

  const order = await getOrderByIdForActor(txResult.orderId, user);
  void notifyNewOrder({
    orderId: order.id,
    orderNumber: order.orderNumber,
    businessName: order.businessName,
    businessType: order.businessType,
    businessTelegramChatId: txResult.businessTelegramChatId,
    customerName: order.customerName,
    customerPhone: order.customerPhone,
    deliveryAddress: order.deliveryAddress,
    items: order.items.map((i) => ({
      itemName: i.itemName,
      quantity: i.quantity,
      lineTotal: i.lineTotal,
    })),
    totalAmount: order.totalAmount,
    promoCode: order.promoCode,
    discountAmount: order.discountAmount,
  });
  void notifyPartnerNewOrderPush({
    orderId: order.id,
    orderNumber: order.orderNumber,
    businessName: order.businessName,
    ownerId: txResult.businessOwnerId,
    totalAmount: order.totalAmount,
  });

  return order;
}

async function hydrateOrders(
  rows: RawOrderRow[],
  dbClient: DbClient = getDb()
): Promise<OrderDto[]> {
  if (rows.length === 0) return [];
  const placeholders = rows.map(() => '?').join(',');
  const orderIds = rows.map((r) => r.id);

  const [items, reviews] = await Promise.all([
    dbClient.all<{
      id: string;
      order_id: string;
      catalog_item_id: string | null;
      item_name: string;
      unit_price: number;
      quantity: number;
      line_total: number;
    }>(
      `SELECT id, order_id, catalog_item_id, item_name, unit_price, quantity, line_total
       FROM order_items
       WHERE order_id IN (${placeholders})`,
      ...orderIds
    ),
    dbClient.all<{
      order_id: string;
      rating: number;
      comment: string;
      created_at: string;
    }>(
      `SELECT order_id, rating, comment, created_at
       FROM order_reviews
       WHERE order_id IN (${placeholders})`,
      ...orderIds
    ),
  ]);

  const itemsByOrder = new Map<string, OrderItemDto[]>();
  for (const item of items) {
    const list = itemsByOrder.get(item.order_id) ?? [];
    list.push({
      id: item.id,
      catalogItemId: item.catalog_item_id,
      itemName: item.item_name,
      unitPrice: Number(item.unit_price),
      quantity: Number(item.quantity),
      lineTotal: Number(item.line_total),
    });
    itemsByOrder.set(item.order_id, list);
  }

  const reviewByOrder = new Map<string, OrderReviewDto>();
  for (const rev of reviews) {
    reviewByOrder.set(rev.order_id, {
      rating: Number(rev.rating),
      comment: rev.comment,
      createdAt: rev.created_at,
    });
  }

  return rows.map((row) => ({
    id: row.id,
    orderNumber: row.order_number,
    customerId: row.customer_id,
    customerName: row.customer_name,
    businessId: row.business_id,
    businessName: row.business_name,
    businessType: row.business_type,
    businessEmoji: row.business_emoji,
    businessPhone: row.business_phone,
    businessAddress: row.business_address,
    status: row.status,
    subtotal: Number(row.subtotal),
    deliveryFee: Number(row.delivery_fee),
    promoCode: row.promo_code ?? null,
    discountAmount: Number(row.discount_amount ?? 0),
    totalAmount: Number(row.total_amount),
    commissionRateSnapshot: bpsToPercent(Number(row.commission_bps_snapshot)),
    commissionAmount: Number(row.commission_amount),
    deliveryAddress: row.delivery_address,
    customerPhone: row.customer_phone,
    scheduledFor: row.scheduled_for,
    paymentMethod: row.payment_method,
    note: row.note,
    cancelReason: row.cancel_reason,
    acceptedAt: row.accepted_at,
    preparingAt: row.preparing_at,
    deliveringAt: row.delivering_at,
    completedAt: row.completed_at,
    cancelledAt: row.cancelled_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    items: itemsByOrder.get(row.id) ?? [],
    review: reviewByOrder.get(row.id) ?? null,
  }));
}

const ORDER_BASE_SELECT = `
  SELECT
    o.*,
    u.full_name as customer_name,
    b.name as business_name,
    b.image_emoji as business_emoji,
    b.phone as business_phone,
    b.address as business_address
  FROM orders o
  JOIN users u ON u.id = o.customer_id
  JOIN businesses b ON b.id = o.business_id
`;

export async function listCustomerOrders(
  customerId: string
): Promise<OrderDto[]> {
  const db = getDb();
  const rows = await db.all<RawOrderRow>(
    `${ORDER_BASE_SELECT} WHERE o.customer_id = ? ORDER BY o.created_at DESC LIMIT 100`,
    customerId
  );
  return hydrateOrders(rows, db);
}

export async function listBusinessOrders(
  businessId: string,
  status?: OrderStatus
): Promise<OrderDto[]> {
  const db = getDb();
  const where = status
    ? 'WHERE o.business_id = ? AND o.status = ?'
    : 'WHERE o.business_id = ?';
  const params: SqlParam[] = status ? [businessId, status] : [businessId];
  const rows = await db.all<RawOrderRow>(
    `${ORDER_BASE_SELECT} ${where} ORDER BY o.created_at DESC LIMIT 100`,
    ...params
  );
  return hydrateOrders(rows, db);
}

export async function listAllOrders(filters: {
  businessType?: BusinessType;
  status?: OrderStatus;
}): Promise<OrderDto[]> {
  const db = getDb();
  const conditions: string[] = [];
  const params: SqlParam[] = [];

  if (filters.businessType) {
    conditions.push('o.business_type = ?');
    params.push(filters.businessType);
  }
  if (filters.status) {
    conditions.push('o.status = ?');
    params.push(filters.status);
  }

  const where =
    conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = await db.all<RawOrderRow>(
    `${ORDER_BASE_SELECT} ${where} ORDER BY o.created_at DESC LIMIT 150`,
    ...params
  );
  return hydrateOrders(rows, db);
}

export async function getOrderByIdForActor(
  orderId: string,
  actor: AuthenticatedUser
): Promise<OrderDto> {
  const db = getDb();
  const rows = await db.all<RawOrderRow>(
    `${ORDER_BASE_SELECT} WHERE o.id = ?`,
    orderId
  );

  const first = rows[0];
  if (!first) {
    throw notFound('Buyurtma topilmadi');
  }

  if (actor.role !== 'ADMIN' && first.customer_id !== actor.id) {
    const biz = await db.get<{ owner_id: string | null }>(
      'SELECT owner_id FROM businesses WHERE id = ?',
      first.business_id
    );

    if (!biz || biz.owner_id !== actor.id) {
      throw forbidden('Bu buyurtmani ko‘rish huquqingiz yo‘q');
    }
  }

  const hydrated = await hydrateOrders(rows, db);
  return hydrated[0]!;
}

export async function transitionOrderStatus(
  orderId: string,
  actor: AuthenticatedUser,
  nextStatus: OrderStatus,
  cancelReason?: string
): Promise<OrderDto> {
  const db = getDb();

  const tgMeta = await withTransaction(db, async (tx) => {
    const order = await tx.get<{
      id: string;
      order_number: string;
      customer_id: string;
      business_id: string;
      business_name: string;
      business_type: BusinessType;
      business_owner_id: string | null;
      business_telegram_chat_id: string | null;
      status: OrderStatus;
      subtotal: number;
      discount_amount: number;
      total_amount: number;
      commission_bps_snapshot: number;
      commission_amount: number;
    }>(
      `SELECT o.*, b.name as business_name, b.type as business_type,
              b.owner_id as business_owner_id, b.telegram_chat_id as business_telegram_chat_id
       FROM orders o
       JOIN businesses b ON b.id = o.business_id
       WHERE o.id = ?`,
      orderId
    );

    if (!order) {
      throw notFound('Buyurtma topilmadi');
    }

    const isCustomer = order.customer_id === actor.id;
    const isBusinessOwner = order.business_owner_id === actor.id;
    const isAdmin = actor.role === 'ADMIN';

    if (!isAdmin && !isBusinessOwner) {
      if (isCustomer && nextStatus === 'CANCELLED' && order.status === 'PENDING') {
        // Customer is allowed to cancel their own still-pending order
      } else {
        throw forbidden('Buyurtma holatini o‘zgartirish huquqingiz yo‘q');
      }
    }

    const allowedNext = VALID_TRANSITIONS[order.status];
    if (!allowedNext.includes(nextStatus)) {
      throw badRequest(
        `Buyurtmani "${order.status}" holatidan "${nextStatus}" holatiga o‘tkazib bo‘lmaydi`
      );
    }

    const now = new Date().toISOString();
    const updates: string[] = ['status = ?', 'updated_at = ?'];
    const params: SqlParam[] = [nextStatus, now];

    if (nextStatus === 'ACCEPTED') {
      updates.push('accepted_at = ?');
      params.push(now);
    } else if (nextStatus === 'PREPARING') {
      updates.push('preparing_at = ?');
      params.push(now);
    } else if (nextStatus === 'DELIVERING') {
      updates.push('delivering_at = ?');
      params.push(now);
    } else if (nextStatus === 'COMPLETED') {
      updates.push('completed_at = ?');
      params.push(now);
    } else if (nextStatus === 'CANCELLED') {
      updates.push('cancelled_at = ?', 'cancel_reason = ?');
      params.push(now, cancelReason?.trim() || 'Bekor qilindi');

      const orderItems = await tx.all<{
        catalog_item_id: string | null;
        quantity: number;
      }>(
        'SELECT catalog_item_id, quantity FROM order_items WHERE order_id = ?',
        order.id
      );

      for (const item of orderItems) {
        if (item.catalog_item_id) {
          await tx.run(
            `UPDATE catalog_items
             SET stock_qty = stock_qty + ?, updated_at = ?
             WHERE id = ? AND stock_qty IS NOT NULL`,
            Number(item.quantity),
            now,
            item.catalog_item_id
          );
        }
      }
    }

    params.push(order.id);
    await tx.run(
      `UPDATE orders SET ${updates.join(', ')} WHERE id = ?`,
      ...params
    );

    const commAmount = Number(order.commission_amount);
    const commBps = Number(order.commission_bps_snapshot);
    const netSubtotal = Math.max(
      0,
      Number(order.subtotal) - Number(order.discount_amount ?? 0)
    );
    if (nextStatus === 'COMPLETED' && commAmount > 0) {
      const ratePercent = bpsToPercent(commBps);
      await tx.run(
        `INSERT INTO system_debt_ledger (
          id, business_id, order_id, entry_type, amount, commission_bps, order_subtotal, description, created_by, created_at
        ) VALUES (?, ?, ?, 'COMMISSION_CHARGE', ?, ?, ?, ?, ?, ?)
        ON CONFLICT (order_id) DO NOTHING`,
        generateId(),
        order.business_id,
        order.id,
        commAmount,
        commBps,
        netSubtotal,
        `Buyurtma #${order.order_number} (${ratePercent}% tizim ulushi)`,
        actor.id,
        now
      );
    }

    await tx.run(
      `INSERT INTO audit_logs (id, actor_id, actor_role, action, entity_type, entity_id, details_json, created_at)
       VALUES (?, ?, ?, 'ORDER_STATUS_CHANGE', 'ORDER', ?, ?, ?)`,
      generateId(),
      actor.id,
      actor.role,
      order.id,
      JSON.stringify({ from: order.status, to: nextStatus }),
      now
    );

    return {
      orderNumber: order.order_number,
      customerId: order.customer_id,
      businessName: order.business_name,
      businessType: order.business_type,
      businessTelegramChatId: order.business_telegram_chat_id,
      totalAmount: Number(order.total_amount),
    };
  });

  void notifyOrderStatusChanged({
    orderId,
    orderNumber: tgMeta.orderNumber,
    businessName: tgMeta.businessName,
    businessType: tgMeta.businessType,
    businessTelegramChatId: tgMeta.businessTelegramChatId,
    status: nextStatus,
    totalAmount: tgMeta.totalAmount,
  });
  if (actor.id !== tgMeta.customerId) {
    void notifyCustomerOrderStatusPush({
      customerId: tgMeta.customerId,
      orderId,
      orderNumber: tgMeta.orderNumber,
      businessName: tgMeta.businessName,
      status: nextStatus,
    });
  }

  return getOrderByIdForActor(orderId, actor);
}

export async function submitOrderReview(
  orderId: string,
  actor: AuthenticatedUser,
  input: { rating: number; comment: string }
): Promise<OrderDto> {
  const db = getDb();

  await withTransaction(db, async (tx) => {
    const order = await tx.get<{
      id: string;
      customer_id: string;
      business_id: string;
      status: OrderStatus;
    }>('SELECT id, customer_id, business_id, status FROM orders WHERE id = ?', orderId);

    if (!order) {
      throw notFound('Buyurtma topilmadi');
    }
    if (order.customer_id !== actor.id) {
      throw forbidden('Faqat o‘zingizning buyurtmangizni baholashingiz mumkin');
    }
    if (order.status !== 'COMPLETED') {
      throw badRequest('Faqat yakunlangan buyurtmalarni baholash mumkin');
    }

    const existingReview = await tx.get<{ id: string }>(
      'SELECT id FROM order_reviews WHERE order_id = ?',
      orderId
    );
    if (existingReview) {
      throw conflict('Bu buyurtma uchun baho allaqachon berilgan');
    }

    const now = new Date().toISOString();
    await tx.run(
      `INSERT INTO order_reviews (id, order_id, business_id, customer_id, rating, comment, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      generateId(),
      orderId,
      order.business_id,
      actor.id,
      input.rating,
      input.comment.trim(),
      now
    );

    const agg = await tx.get<{ cnt: number; sum_rating: number }>(
      `SELECT COUNT(*) as cnt, COALESCE(SUM(rating), 0) as sum_rating
       FROM order_reviews
       WHERE business_id = ?`,
      order.business_id
    );
    const count = Number(agg?.cnt ?? 0);
    if (count > 0) {
      const avg = Math.round((Number(agg?.sum_rating ?? 0) / count) * 10) / 10;
      await tx.run(
        'UPDATE businesses SET rating = ?, updated_at = ? WHERE id = ?',
        avg,
        now,
        order.business_id
      );
    }
  });

  return getOrderByIdForActor(orderId, actor);
}
