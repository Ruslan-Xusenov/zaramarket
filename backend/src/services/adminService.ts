import { DbClient, getDb, withTransaction } from '../db/database';
import { AuthenticatedUser } from '../middleware/auth';
import { badRequest, conflict, notFound } from '../utils/errors';
import { percentToBps } from '../utils/money';
import { generateId, hashPassword, normalizePhone, UserRole } from '../utils/security';
import {
  BusinessDto,
  BusinessType,
  getBusinessById,
  getBusinessDebtSummary,
  listBusinesses,
  listPromotions,
  listServiceCategories,
  PromotionDto,
  PromotionKind,
  PromotionTone,
  ServiceCategoryDto,
  SystemDebtSummaryDto,
} from './businessService';
import { listAllOrders, OrderDto, OrderStatus } from './orderService';

function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/['‘’`"]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

async function recordAudit(
  actor: AuthenticatedUser,
  action: string,
  entityType: string,
  entityId: string,
  details: Record<string, unknown>,
  dbClient: DbClient = getDb()
): Promise<void> {
  await dbClient.run(
    `INSERT INTO audit_logs (id, actor_id, actor_role, action, entity_type, entity_id, details_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    generateId(),
    actor.id,
    actor.role,
    action,
    entityType,
    entityId,
    JSON.stringify(details),
    new Date().toISOString()
  );
}

export async function getAdminOverview(): Promise<{
  counts: {
    shops: number;
    cafes: number;
    services: number;
    serviceCategories: number;
    totalOrders: number;
    activeOrders: number;
  };
  financials: {
    totalCompletedGmv: number;
    totalSystemDebtOutstanding: number;
    totalSystemFeeAccrued: number;
    totalSystemSettled: number;
  };
  recentAuditLogs: Array<{
    id: string;
    actorRole: string;
    action: string;
    entityType: string;
    entityId: string;
    detailsJson: string;
    createdAt: string;
  }>;
}> {
  const db = getDb();

  const [bizCounts, catCount, orderCounts, ledgerAgg, logs] = await Promise.all([
    db.get<{ shops: number | null; cafes: number | null; services: number | null }>(
      `SELECT
        SUM(CASE WHEN type = 'SHOP' AND is_active = 1 THEN 1 ELSE 0 END) as shops,
        SUM(CASE WHEN type = 'CAFE' AND is_active = 1 THEN 1 ELSE 0 END) as cafes,
        SUM(CASE WHEN type = 'SERVICE' AND is_active = 1 THEN 1 ELSE 0 END) as services
       FROM businesses`
    ),
    db.get<{ cnt: number }>(
      'SELECT COUNT(*) as cnt FROM service_categories WHERE is_active = 1'
    ),
    db.get<{
      total_orders: number;
      active_orders: number | null;
      completed_gmv: number;
    }>(
      `SELECT
        COUNT(*) as total_orders,
        SUM(CASE WHEN status IN ('PENDING','ACCEPTED','PREPARING','DELIVERING') THEN 1 ELSE 0 END) as active_orders,
        COALESCE(SUM(CASE WHEN status = 'COMPLETED' THEN subtotal ELSE 0 END), 0) as completed_gmv
       FROM orders`
    ),
    db.get<{
      total_accrued: number;
      total_settled: number;
      outstanding: number;
    }>(
      `SELECT
        COALESCE(SUM(CASE WHEN entry_type = 'COMMISSION_CHARGE' THEN amount ELSE 0 END), 0) as total_accrued,
        COALESCE(SUM(CASE WHEN entry_type = 'SYSTEM_SETTLEMENT' THEN ABS(amount) ELSE 0 END), 0) as total_settled,
        COALESCE(SUM(amount), 0) as outstanding
       FROM system_debt_ledger`
    ),
    db.all<{
      id: string;
      actor_role: string;
      action: string;
      entity_type: string;
      entity_id: string;
      details_json: string;
      created_at: string;
    }>(
      `SELECT id, actor_role, action, entity_type, entity_id, details_json, created_at
       FROM audit_logs
       ORDER BY created_at DESC
       LIMIT 20`
    ),
  ]);

  return {
    counts: {
      shops: Number(bizCounts?.shops ?? 0),
      cafes: Number(bizCounts?.cafes ?? 0),
      services: Number(bizCounts?.services ?? 0),
      serviceCategories: Number(catCount?.cnt ?? 0),
      totalOrders: Number(orderCounts?.total_orders ?? 0),
      activeOrders: Number(orderCounts?.active_orders ?? 0),
    },
    financials: {
      totalCompletedGmv: Number(orderCounts?.completed_gmv ?? 0),
      totalSystemDebtOutstanding: Math.max(0, Number(ledgerAgg?.outstanding ?? 0)),
      totalSystemFeeAccrued: Number(ledgerAgg?.total_accrued ?? 0),
      totalSystemSettled: Number(ledgerAgg?.total_settled ?? 0),
    },
    recentAuditLogs: logs.map((l) => ({
      id: l.id,
      actorRole: l.actor_role,
      action: l.action,
      entityType: l.entity_type,
      entityId: l.entity_id,
      detailsJson: l.details_json,
      createdAt: l.created_at,
    })),
  };
}

// --- Service Categories CRUD ---

export async function createServiceCategory(
  actor: AuthenticatedUser,
  input: {
    name: string;
    slug?: string;
    description: string;
    icon: string;
    sortOrder: number;
    isActive: boolean;
  }
): Promise<ServiceCategoryDto> {
  const db = getDb();
  const baseSlug =
    input.slug?.trim() || slugify(input.name) || `cat-${Date.now()}`;
  const existing = await db.get<{ id: string }>(
    'SELECT id FROM service_categories WHERE slug = ?',
    baseSlug
  );
  const finalSlug = existing
    ? `${baseSlug}-${Math.floor(100 + Math.random() * 899)}`
    : baseSlug;

  const id = generateId();
  const now = new Date().toISOString();

  await db.run(
    `INSERT INTO service_categories (id, slug, name, description, icon, sort_order, is_active, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    finalSlug,
    input.name.trim(),
    input.description.trim(),
    input.icon.trim(),
    input.sortOrder,
    input.isActive ? 1 : 0,
    now,
    now
  );

  await recordAudit(actor, 'CREATE_SERVICE_CATEGORY', 'SERVICE_CATEGORY', id, {
    name: input.name,
  });

  const cats = await listServiceCategories(true);
  return cats.find((c) => c.id === id)!;
}

export async function updateServiceCategory(
  actor: AuthenticatedUser,
  categoryId: string,
  input: Partial<{
    name: string;
    slug: string;
    description: string;
    icon: string;
    sortOrder: number;
    isActive: boolean;
  }>
): Promise<ServiceCategoryDto> {
  const db = getDb();
  const existing = await db.get<{
    id: string;
    slug: string;
    name: string;
    description: string;
    icon: string;
    sort_order: number;
    is_active: number;
  }>('SELECT * FROM service_categories WHERE id = ?', categoryId);

  if (!existing) {
    throw notFound('Xizmat kategoriyasi topilmadi');
  }

  const nextSlug = input.slug?.trim() || existing.slug;
  if (nextSlug !== existing.slug) {
    const dup = await db.get<{ id: string }>(
      'SELECT id FROM service_categories WHERE slug = ? AND id != ?',
      nextSlug,
      categoryId
    );
    if (dup) throw conflict('Bu slug allaqachon band');
  }

  await db.run(
    `UPDATE service_categories
     SET slug = ?, name = ?, description = ?, icon = ?, sort_order = ?, is_active = ?, updated_at = ?
     WHERE id = ?`,
    nextSlug,
    input.name?.trim() ?? existing.name,
    input.description?.trim() ?? existing.description,
    input.icon?.trim() ?? existing.icon,
    input.sortOrder ?? Number(existing.sort_order),
    input.isActive !== undefined
      ? input.isActive
        ? 1
        : 0
      : Number(existing.is_active),
    new Date().toISOString(),
    categoryId
  );

  await recordAudit(
    actor,
    'UPDATE_SERVICE_CATEGORY',
    'SERVICE_CATEGORY',
    categoryId,
    input
  );
  const cats = await listServiceCategories(true);
  return cats.find((c) => c.id === categoryId)!;
}

export async function deleteServiceCategory(
  actor: AuthenticatedUser,
  categoryId: string
): Promise<void> {
  const db = getDb();
  const linked = await db.get<{ cnt: number }>(
    'SELECT COUNT(*) as cnt FROM businesses WHERE service_category_id = ?',
    categoryId
  );

  if ((linked?.cnt ?? 0) > 0) {
    throw badRequest(
      `Bu kategoriyaga biriktirilgan ${linked?.cnt ?? 0} ta xizmat mavjud. Avval ularni o‘chiring yoki boshqa kategoriyaga o‘tkazing`
    );
  }

  const res = await db.run(
    'DELETE FROM service_categories WHERE id = ?',
    categoryId
  );
  if (res.changes === 0) {
    throw notFound('Xizmat kategoriyasi topilmadi');
  }

  await recordAudit(actor, 'DELETE_SERVICE_CATEGORY', 'SERVICE_CATEGORY', categoryId, {});
}

// --- Businesses CRUD & Commission % Management ---

export async function createBusiness(
  actor: AuthenticatedUser,
  input: {
    type: BusinessType;
    serviceCategoryId?: string | null;
    ownerId?: string | null;
    ownerAccount?: {
      fullName: string;
      phone: string;
      password: string;
    };
    name: string;
    description: string;
    address: string;
    phone: string;
    commissionRate: number;
    deliveryFee: number;
    estimatedMinutes: number;
    imageEmoji: string;
    imageUrl?: string | null;
    telegramChatId?: string | null;
    accentColor: string;
    isOpen: boolean;
    isFeatured: boolean;
    isActive: boolean;
  }
): Promise<BusinessDto> {
  const db = getDb();

  let prehashedOwnerPassword: string | null = null;
  if (input.ownerAccount) {
    prehashedOwnerPassword = await hashPassword(input.ownerAccount.password);
  }

  const commissionBps = percentToBps(input.commissionRate);

  const bizId = await withTransaction(db, async (tx) => {
    if (input.type === 'SERVICE' && input.serviceCategoryId) {
      const cat = await tx.get<{ id: string }>(
        'SELECT id FROM service_categories WHERE id = ?',
        input.serviceCategoryId
      );
      if (!cat) {
        throw badRequest('Tanlangan xizmat kategoriyasi topilmadi');
      }
    }

    let resolvedOwnerId: string | null = input.ownerId ?? null;

    if (input.ownerAccount) {
      const normPhone = normalizePhone(input.ownerAccount.phone);
      const dupPhone = await tx.get<{ id: string }>(
        'SELECT id FROM users WHERE phone = ?',
        normPhone
      );
      if (dupPhone) {
        throw conflict('Egasi uchun kiritilgan telefon raqami allaqachon mavjud');
      }
      const ownerRole: UserRole =
        input.type === 'CAFE' ? 'CAFE' : input.type === 'SHOP' ? 'SELLER' : 'ADMIN';

      resolvedOwnerId = generateId();
      const now = new Date().toISOString();
      await tx.run(
        `INSERT INTO users (id, full_name, phone, email, password_hash, role, is_active, created_at, updated_at)
         VALUES (?, ?, ?, NULL, ?, ?, 1, ?, ?)`,
        resolvedOwnerId,
        input.ownerAccount.fullName.trim(),
        normPhone,
        prehashedOwnerPassword!,
        ownerRole,
        now,
        now
      );
    } else if (resolvedOwnerId) {
      const ownerRow = await tx.get<{ id: string }>(
        'SELECT id FROM users WHERE id = ?',
        resolvedOwnerId
      );
      if (!ownerRow) {
        throw badRequest('Ko‘rsatilgan foydalanuvchi topilmadi');
      }
    } else if (input.type === 'SERVICE') {
      resolvedOwnerId = actor.id;
    }

    const newBizId = generateId();
    const now = new Date().toISOString();
    const cleanImageUrl =
      input.imageUrl && input.imageUrl.trim().length > 0
        ? input.imageUrl.trim()
        : null;
    const cleanTelegramChatId =
      input.telegramChatId && input.telegramChatId.trim().length > 0
        ? input.telegramChatId.trim()
        : null;

    await tx.run(
      `INSERT INTO businesses (
        id, owner_id, type, service_category_id, name, description, address, phone,
        commission_bps, delivery_fee, estimated_minutes, rating, image_emoji, image_url, telegram_chat_id, accent_color,
        is_open, is_featured, is_active, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 4.9, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      newBizId,
      resolvedOwnerId,
      input.type,
      input.type === 'SERVICE' ? input.serviceCategoryId ?? null : null,
      input.name.trim(),
      input.description.trim(),
      input.address.trim(),
      input.phone.trim(),
      commissionBps,
      input.deliveryFee,
      input.estimatedMinutes,
      input.imageEmoji.trim(),
      cleanImageUrl,
      cleanTelegramChatId,
      input.accentColor,
      input.isOpen ? 1 : 0,
      input.isFeatured ? 1 : 0,
      input.isActive ? 1 : 0,
      now,
      now
    );

    await recordAudit(
      actor,
      'CREATE_BUSINESS',
      'BUSINESS',
      newBizId,
      {
        name: input.name,
        type: input.type,
        commissionRate: input.commissionRate,
      },
      tx
    );

    return newBizId;
  });

  return getBusinessById(bizId, true);
}

export async function updateBusiness(
  actor: AuthenticatedUser,
  businessId: string,
  input: Partial<{
    serviceCategoryId: string | null;
    ownerId: string | null;
    name: string;
    description: string;
    address: string;
    phone: string;
    commissionRate: number;
    deliveryFee: number;
    estimatedMinutes: number;
    imageEmoji: string;
    imageUrl: string | null;
    telegramChatId: string | null;
    accentColor: string;
    isOpen: boolean;
    isFeatured: boolean;
    isActive: boolean;
  }>
): Promise<BusinessDto> {
  const db = getDb();
  const existing = await db.get<{
    id: string;
    owner_id: string | null;
    type: BusinessType;
    service_category_id: string | null;
    name: string;
    description: string;
    address: string;
    phone: string;
    commission_bps: number;
    delivery_fee: number;
    estimated_minutes: number;
    image_emoji: string;
    image_url: string | null;
    telegram_chat_id: string | null;
    accent_color: string;
    is_open: number;
    is_featured: number;
    is_active: number;
  }>('SELECT * FROM businesses WHERE id = ?', businessId);

  if (!existing) {
    throw notFound('Biznes topilmadi');
  }

  const nextCommissionBps =
    input.commissionRate !== undefined
      ? percentToBps(input.commissionRate)
      : Number(existing.commission_bps);

  const nextImageUrl =
    input.imageUrl !== undefined
      ? input.imageUrl && input.imageUrl.trim().length > 0
        ? input.imageUrl.trim()
        : null
      : existing.image_url;

  const nextTelegramChatId =
    input.telegramChatId !== undefined
      ? input.telegramChatId && input.telegramChatId.trim().length > 0
        ? input.telegramChatId.trim()
        : null
      : existing.telegram_chat_id;

  await db.run(
    `UPDATE businesses
     SET service_category_id = ?, owner_id = ?, name = ?, description = ?, address = ?, phone = ?,
         commission_bps = ?, delivery_fee = ?, estimated_minutes = ?, image_emoji = ?, image_url = ?, telegram_chat_id = ?, accent_color = ?,
         is_open = ?, is_featured = ?, is_active = ?, updated_at = ?
     WHERE id = ?`,
    input.serviceCategoryId !== undefined
      ? input.serviceCategoryId
      : existing.service_category_id,
    input.ownerId !== undefined ? input.ownerId : existing.owner_id,
    input.name?.trim() ?? existing.name,
    input.description?.trim() ?? existing.description,
    input.address?.trim() ?? existing.address,
    input.phone?.trim() ?? existing.phone,
    nextCommissionBps,
    input.deliveryFee ?? Number(existing.delivery_fee),
    input.estimatedMinutes ?? Number(existing.estimated_minutes),
    input.imageEmoji?.trim() ?? existing.image_emoji,
    nextImageUrl,
    nextTelegramChatId,
    input.accentColor ?? existing.accent_color,
    input.isOpen !== undefined
      ? input.isOpen
        ? 1
        : 0
      : Number(existing.is_open),
    input.isFeatured !== undefined
      ? input.isFeatured
        ? 1
        : 0
      : Number(existing.is_featured),
    input.isActive !== undefined
      ? input.isActive
        ? 1
        : 0
      : Number(existing.is_active),
    new Date().toISOString(),
    businessId
  );

  await recordAudit(actor, 'UPDATE_BUSINESS', 'BUSINESS', businessId, input);
  return getBusinessById(businessId, true);
}

export async function updateBusinessCommission(
  actor: AuthenticatedUser,
  businessId: string,
  commissionRate: number
): Promise<BusinessDto> {
  return updateBusiness(actor, businessId, { commissionRate });
}

export async function deleteBusiness(
  actor: AuthenticatedUser,
  businessId: string
): Promise<{ softDeleted: boolean }> {
  const db = getDb();
  const orderRef = await db.get<{ cnt: number }>(
    'SELECT COUNT(*) as cnt FROM orders WHERE business_id = ?',
    businessId
  );

  if ((orderRef?.cnt ?? 0) > 0) {
    const res = await db.run(
      'UPDATE businesses SET is_active = 0, is_open = 0, updated_at = ? WHERE id = ?',
      new Date().toISOString(),
      businessId
    );
    if (res.changes === 0) throw notFound('Biznes topilmadi');
    await recordAudit(actor, 'DEACTIVATE_BUSINESS', 'BUSINESS', businessId, {
      reason: 'Has historical orders',
    });
    return { softDeleted: true };
  }

  const res = await db.run('DELETE FROM businesses WHERE id = ?', businessId);
  if (res.changes === 0) {
    throw notFound('Biznes topilmadi');
  }
  await recordAudit(actor, 'DELETE_BUSINESS', 'BUSINESS', businessId, {});
  return { softDeleted: false };
}

export async function listAllBusinessDebts(): Promise<SystemDebtSummaryDto[]> {
  const businesses = await listBusinesses({ includeInactive: true });
  return Promise.all(businesses.map((b) => getBusinessDebtSummary(b.id)));
}

export async function settleBusinessDebt(
  actor: AuthenticatedUser,
  businessId: string,
  amount: number,
  description: string
): Promise<SystemDebtSummaryDto> {
  const db = getDb();
  const summary = await getBusinessDebtSummary(businessId);
  if (summary.currentSystemDebt <= 0) {
    throw badRequest('Ushbu biznesning tizim oldida qarzdorligi mavjud emas');
  }
  if (amount > summary.currentSystemDebt) {
    throw badRequest(
      `To‘lov summasi joriy qarzdorlikdan (${summary.currentSystemDebt} so‘m) oshmasligi kerak`
    );
  }

  const now = new Date().toISOString();
  await withTransaction(db, async (tx) => {
    await tx.run(
      `INSERT INTO system_debt_ledger (
        id, business_id, order_id, entry_type, amount, commission_bps, order_subtotal, description, created_by, created_at
      ) VALUES (?, ?, NULL, 'SYSTEM_SETTLEMENT', ?, 0, 0, ?, ?, ?)`,
      generateId(),
      businessId,
      -amount,
      description.trim(),
      actor.id,
      now
    );

    await recordAudit(
      actor,
      'SETTLE_SYSTEM_DEBT',
      'BUSINESS',
      businessId,
      { amount },
      tx
    );
  });

  return getBusinessDebtSummary(businessId);
}

export async function listAdminOrders(filters: {
  businessType?: BusinessType;
  status?: OrderStatus;
}): Promise<OrderDto[]> {
  return listAllOrders(filters);
}

export async function listPartnerUsers(): Promise<
  Array<{ id: string; fullName: string; phone: string; role: UserRole }>
> {
  const db = getDb();
  const rows = await db.all<{
    id: string;
    full_name: string;
    phone: string;
    role: UserRole;
  }>(
    `SELECT id, full_name, phone, role
     FROM users
     WHERE role IN ('SELLER', 'CAFE', 'ADMIN') AND is_active = 1
     ORDER BY full_name ASC`
  );

  return rows.map((r) => ({
    id: r.id,
    fullName: r.full_name,
    phone: r.phone,
    role: r.role,
  }));
}

// --- Promotions & News CRUD ---

export async function createPromotion(
  actor: AuthenticatedUser,
  input: {
    kind: PromotionKind;
    title: string;
    subtitle: string;
    badgeText: string;
    businessId?: string | null;
    accentTone: PromotionTone;
    sortOrder: number;
    isActive: boolean;
  }
): Promise<PromotionDto> {
  const db = getDb();
  if (input.businessId) {
    const biz = await db.get<{ id: string }>(
      'SELECT id FROM businesses WHERE id = ?',
      input.businessId
    );
    if (!biz) {
      throw badRequest('Tanlangan biznes topilmadi');
    }
  }

  const id = generateId();
  const now = new Date().toISOString();
  await db.run(
    `INSERT INTO promotions (
      id, kind, title, subtitle, badge_text, business_id, accent_tone, sort_order, is_active, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    input.kind,
    input.title.trim(),
    input.subtitle.trim(),
    input.badgeText.trim(),
    input.businessId ?? null,
    input.accentTone,
    input.sortOrder,
    input.isActive ? 1 : 0,
    now,
    now
  );

  await recordAudit(actor, 'CREATE_PROMOTION', 'PROMOTION', id, {
    title: input.title,
    kind: input.kind,
  });

  const promos = await listPromotions(true);
  return promos.find((p) => p.id === id)!;
}

export async function updatePromotion(
  actor: AuthenticatedUser,
  promotionId: string,
  input: Partial<{
    kind: PromotionKind;
    title: string;
    subtitle: string;
    badgeText: string;
    businessId: string | null;
    accentTone: PromotionTone;
    sortOrder: number;
    isActive: boolean;
  }>
): Promise<PromotionDto> {
  const db = getDb();
  const existing = await db.get<{
    id: string;
    kind: PromotionKind;
    title: string;
    subtitle: string;
    badge_text: string;
    business_id: string | null;
    accent_tone: PromotionTone;
    sort_order: number;
    is_active: number;
  }>('SELECT * FROM promotions WHERE id = ?', promotionId);

  if (!existing) {
    throw notFound('Yangilik yoki aksiya topilmadi');
  }

  if (input.businessId) {
    const biz = await db.get<{ id: string }>(
      'SELECT id FROM businesses WHERE id = ?',
      input.businessId
    );
    if (!biz) {
      throw badRequest('Tanlangan biznes topilmadi');
    }
  }

  await db.run(
    `UPDATE promotions
     SET kind = ?, title = ?, subtitle = ?, badge_text = ?, business_id = ?,
         accent_tone = ?, sort_order = ?, is_active = ?, updated_at = ?
     WHERE id = ?`,
    input.kind ?? existing.kind,
    input.title?.trim() ?? existing.title,
    input.subtitle?.trim() ?? existing.subtitle,
    input.badgeText?.trim() ?? existing.badge_text,
    input.businessId !== undefined ? input.businessId : existing.business_id,
    input.accentTone ?? existing.accent_tone,
    input.sortOrder ?? Number(existing.sort_order),
    input.isActive !== undefined
      ? input.isActive
        ? 1
        : 0
      : Number(existing.is_active),
    new Date().toISOString(),
    promotionId
  );

  await recordAudit(actor, 'UPDATE_PROMOTION', 'PROMOTION', promotionId, input);
  const promos = await listPromotions(true);
  return promos.find((p) => p.id === promotionId)!;
}

export async function deletePromotion(
  actor: AuthenticatedUser,
  promotionId: string
): Promise<void> {
  const db = getDb();
  const res = await db.run('DELETE FROM promotions WHERE id = ?', promotionId);
  if (res.changes === 0) {
    throw notFound('Yangilik yoki aksiya topilmadi');
  }
  await recordAudit(actor, 'DELETE_PROMOTION', 'PROMOTION', promotionId, {});
}
