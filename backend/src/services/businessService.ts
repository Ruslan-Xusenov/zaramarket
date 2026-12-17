import { DbClient, getDb, SqlParam } from '../db/database';
import { notFound } from '../utils/errors';
import { bpsToPercent } from '../utils/money';

export type BusinessType = 'SHOP' | 'CAFE' | 'SERVICE';

export interface ServiceCategoryDto {
  id: string;
  slug: string;
  name: string;
  description: string;
  icon: string;
  sortOrder: number;
  isActive: boolean;
  businessCount: number;
}

export interface BusinessDto {
  id: string;
  ownerId: string | null;
  ownerName: string | null;
  type: BusinessType;
  serviceCategoryId: string | null;
  serviceCategoryName: string | null;
  name: string;
  description: string;
  address: string;
  phone: string;
  commissionRate: number;
  deliveryFee: number;
  estimatedMinutes: number;
  rating: number;
  imageEmoji: string;
  imageUrl: string | null;
  telegramChatId: string | null;
  accentColor: string;
  isOpen: boolean;
  isFeatured: boolean;
  isActive: boolean;
  itemCount: number;
}

export type PromotionKind = 'PROMO' | 'NEWS';
export type PromotionTone = 'cobalt' | 'emerald' | 'amber' | 'slate';

export interface PromotionDto {
  id: string;
  kind: PromotionKind;
  title: string;
  subtitle: string;
  badgeText: string;
  businessId: string | null;
  businessName: string | null;
  accentTone: PromotionTone;
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
}

export interface CatalogItemDto {
  id: string;
  businessId: string;
  categoryName: string;
  name: string;
  description: string;
  price: number;
  unit: string;
  stockQty: number | null;
  prepMinutes: number;
  imageUrl: string | null;
  isAvailable: boolean;
}

export interface SystemDebtSummaryDto {
  businessId: string;
  businessName: string;
  businessType: BusinessType;
  commissionRate: number;
  totalSalesAmount: number;
  completedOrdersCount: number;
  totalSystemFeeAccrued: number;
  totalSettledToSystem: number;
  currentSystemDebt: number;
  debtOwnerLabel: string;
  explanation: string;
}

export interface DebtLedgerEntryDto {
  id: string;
  businessId: string;
  orderId: string | null;
  orderNumber: string | null;
  entryType: 'COMMISSION_CHARGE' | 'SYSTEM_SETTLEMENT';
  amount: number;
  commissionRate: number;
  orderSubtotal: number;
  description: string;
  createdAt: string;
}

export interface BusinessReviewDto {
  id: string;
  customerName: string;
  rating: number;
  comment: string;
  createdAt: string;
}

interface RawBusinessRow {
  id: string;
  owner_id: string | null;
  owner_name: string | null;
  type: BusinessType;
  service_category_id: string | null;
  service_category_name: string | null;
  name: string;
  description: string;
  address: string;
  phone: string;
  commission_bps: number;
  delivery_fee: number;
  estimated_minutes: number;
  rating: number;
  image_emoji: string;
  image_url: string | null;
  telegram_chat_id: string | null;
  accent_color: string;
  is_open: number;
  is_featured: number;
  is_active: number;
  item_count: number;
}

export function mapBusinessRow(row: RawBusinessRow): BusinessDto {
  return {
    id: row.id,
    ownerId: row.owner_id,
    ownerName: row.owner_name,
    type: row.type,
    serviceCategoryId: row.service_category_id,
    serviceCategoryName: row.service_category_name,
    name: row.name,
    description: row.description,
    address: row.address,
    phone: row.phone,
    commissionRate: bpsToPercent(Number(row.commission_bps)),
    deliveryFee: Number(row.delivery_fee),
    estimatedMinutes: Number(row.estimated_minutes),
    rating: Number(row.rating),
    imageEmoji: row.image_emoji,
    imageUrl: row.image_url,
    telegramChatId: row.telegram_chat_id,
    accentColor: row.accent_color,
    isOpen: Number(row.is_open) === 1,
    isFeatured: Number(row.is_featured) === 1,
    isActive: Number(row.is_active) === 1,
    itemCount: Number(row.item_count ?? 0),
  };
}

const BUSINESS_SELECT = `
  SELECT
    b.id,
    b.owner_id,
    u.full_name as owner_name,
    b.type,
    b.service_category_id,
    sc.name as service_category_name,
    b.name,
    b.description,
    b.address,
    b.phone,
    b.commission_bps,
    b.delivery_fee,
    b.estimated_minutes,
    b.rating,
    b.image_emoji,
    b.image_url,
    b.telegram_chat_id,
    b.accent_color,
    b.is_open,
    b.is_featured,
    b.is_active,
    (SELECT COUNT(*) FROM catalog_items ci WHERE ci.business_id = b.id AND ci.is_available = 1) as item_count
  FROM businesses b
  LEFT JOIN users u ON u.id = b.owner_id
  LEFT JOIN service_categories sc ON sc.id = b.service_category_id
`;

export async function listServiceCategories(
  includeInactive = false
): Promise<ServiceCategoryDto[]> {
  const db = getDb();
  const where = includeInactive ? '' : 'WHERE sc.is_active = 1';
  const rows = await db.all<{
    id: string;
    slug: string;
    name: string;
    description: string;
    icon: string;
    sort_order: number;
    is_active: number;
    business_count: number;
  }>(
    `SELECT
      sc.id, sc.slug, sc.name, sc.description, sc.icon, sc.sort_order, sc.is_active,
      (SELECT COUNT(*) FROM businesses b WHERE b.service_category_id = sc.id AND b.is_active = 1) as business_count
     FROM service_categories sc
     ${where}
     ORDER BY sc.sort_order ASC, sc.name ASC`
  );

  return rows.map((row) => ({
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    icon: row.icon,
    sortOrder: Number(row.sort_order),
    isActive: Number(row.is_active) === 1,
    businessCount: Number(row.business_count ?? 0),
  }));
}

export async function listBusinesses(filters: {
  type?: BusinessType;
  serviceCategoryId?: string;
  search?: string;
  featuredOnly?: boolean;
  includeInactive?: boolean;
}): Promise<BusinessDto[]> {
  const db = getDb();
  const conditions: string[] = [];
  const params: SqlParam[] = [];

  if (!filters.includeInactive) {
    conditions.push('b.is_active = 1');
  }
  if (filters.featuredOnly) {
    conditions.push('b.is_featured = 1');
  }
  if (filters.type) {
    conditions.push('b.type = ?');
    params.push(filters.type);
  }
  if (filters.serviceCategoryId) {
    conditions.push('b.service_category_id = ?');
    params.push(filters.serviceCategoryId);
  }
  if (filters.search && filters.search.trim().length > 0) {
    const q = `%${filters.search.trim()}%`;
    conditions.push(
      `(LOWER(b.name) LIKE LOWER(?) OR LOWER(b.description) LIKE LOWER(?) OR EXISTS (
         SELECT 1 FROM catalog_items ci
         WHERE ci.business_id = b.id AND ci.is_available = 1 AND LOWER(ci.name) LIKE LOWER(?)
       ))`
    );
    params.push(q, q, q);
  }

  const whereClause =
    conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = await db.all<RawBusinessRow>(
    `${BUSINESS_SELECT} ${whereClause} ORDER BY b.is_featured DESC, b.is_open DESC, b.rating DESC, b.name ASC`,
    ...params
  );

  return rows.map((row) => mapBusinessRow(row));
}

export async function listPromotions(
  includeInactive = false
): Promise<PromotionDto[]> {
  const db = getDb();
  const where = includeInactive ? '' : 'WHERE p.is_active = 1';
  const rows = await db.all<{
    id: string;
    kind: PromotionKind;
    title: string;
    subtitle: string;
    badge_text: string;
    business_id: string | null;
    business_name: string | null;
    accent_tone: PromotionTone;
    sort_order: number;
    is_active: number;
    created_at: string;
  }>(
    `SELECT p.id, p.kind, p.title, p.subtitle, p.badge_text, p.business_id,
            b.name as business_name, p.accent_tone, p.sort_order, p.is_active, p.created_at
     FROM promotions p
     LEFT JOIN businesses b ON b.id = p.business_id
     ${where}
     ORDER BY p.sort_order ASC, p.created_at DESC`
  );

  return rows.map((r) => ({
    id: r.id,
    kind: r.kind,
    title: r.title,
    subtitle: r.subtitle,
    badgeText: r.badge_text,
    businessId: r.business_id,
    businessName: r.business_name,
    accentTone: r.accent_tone,
    sortOrder: Number(r.sort_order),
    isActive: Number(r.is_active) === 1,
    createdAt: r.created_at,
  }));
}

export async function getBusinessById(
  businessId: string,
  includeInactive = false,
  dbClient: DbClient = getDb()
): Promise<BusinessDto> {
  const extra = includeInactive ? '' : 'AND b.is_active = 1';
  const row = await dbClient.get<RawBusinessRow>(
    `${BUSINESS_SELECT} WHERE b.id = ? ${extra}`,
    businessId
  );

  if (!row) {
    throw notFound('Biznes yoki xizmat topilmadi');
  }
  return mapBusinessRow(row);
}

export async function listCatalogItems(
  businessId: string,
  includeUnavailable = false
): Promise<CatalogItemDto[]> {
  const db = getDb();
  const extra = includeUnavailable ? '' : 'AND is_available = 1';
  const rows = await db.all<{
    id: string;
    business_id: string;
    category_name: string;
    name: string;
    description: string;
    price: number;
    unit: string;
    stock_qty: number | null;
    prep_minutes: number;
    image_url: string | null;
    is_available: number;
  }>(
    `SELECT id, business_id, category_name, name, description, price, unit, stock_qty, prep_minutes, image_url, is_available
     FROM catalog_items
     WHERE business_id = ? ${extra}
     ORDER BY category_name ASC, name ASC`,
    businessId
  );

  return rows.map((r) => ({
    id: r.id,
    businessId: r.business_id,
    categoryName: r.category_name,
    name: r.name,
    description: r.description,
    price: Number(r.price),
    unit: r.unit,
    stockQty: r.stock_qty !== null ? Number(r.stock_qty) : null,
    prepMinutes: Number(r.prep_minutes),
    imageUrl: r.image_url,
    isAvailable: Number(r.is_available) === 1,
  }));
}

export async function searchPlatform(query: string): Promise<{
  businesses: BusinessDto[];
  items: Array<CatalogItemDto & { businessName: string; businessType: BusinessType }>;
}> {
  const db = getDb();
  const q = `%${query.trim()}%`;
  const [businesses, itemRows] = await Promise.all([
    listBusinesses({ search: query, includeInactive: false }),
    db.all<{
      id: string;
      business_id: string;
      category_name: string;
      name: string;
      description: string;
      price: number;
      unit: string;
      stock_qty: number | null;
      prep_minutes: number;
      image_url: string | null;
      is_available: number;
      business_name: string;
      business_type: BusinessType;
    }>(
      `SELECT ci.id, ci.business_id, ci.category_name, ci.name, ci.description,
              ci.price, ci.unit, ci.stock_qty, ci.prep_minutes, ci.image_url, ci.is_available,
              b.name as business_name, b.type as business_type
       FROM catalog_items ci
       JOIN businesses b ON b.id = ci.business_id
       WHERE b.is_active = 1 AND ci.is_available = 1
         AND (LOWER(ci.name) LIKE LOWER(?) OR LOWER(ci.category_name) LIKE LOWER(?) OR LOWER(ci.description) LIKE LOWER(?))
       ORDER BY ci.name ASC
       LIMIT 30`,
      q,
      q,
      q
    ),
  ]);

  return {
    businesses,
    items: itemRows.map((r) => ({
      id: r.id,
      businessId: r.business_id,
      categoryName: r.category_name,
      name: r.name,
      description: r.description,
      price: Number(r.price),
      unit: r.unit,
      stockQty: r.stock_qty !== null ? Number(r.stock_qty) : null,
      prepMinutes: Number(r.prep_minutes),
      imageUrl: r.image_url,
      isAvailable: Number(r.is_available) === 1,
      businessName: r.business_name,
      businessType: r.business_type,
    })),
  };
}

export async function getBusinessDebtSummary(
  businessId: string,
  dbClient: DbClient = getDb()
): Promise<SystemDebtSummaryDto> {
  const biz = await getBusinessById(businessId, true, dbClient);

  const [salesAgg, ledgerAgg] = await Promise.all([
    dbClient.get<{ total_sales: number; completed_count: number }>(
      `SELECT COALESCE(SUM(subtotal), 0) as total_sales, COUNT(*) as completed_count
       FROM orders
       WHERE business_id = ? AND status = 'COMPLETED'`,
      businessId
    ),
    dbClient.get<{
      total_accrued: number;
      total_settled: number;
      current_debt: number;
    }>(
      `SELECT
        COALESCE(SUM(CASE WHEN entry_type = 'COMMISSION_CHARGE' THEN amount ELSE 0 END), 0) as total_accrued,
        COALESCE(SUM(CASE WHEN entry_type = 'SYSTEM_SETTLEMENT' THEN ABS(amount) ELSE 0 END), 0) as total_settled,
        COALESCE(SUM(amount), 0) as current_debt
       FROM system_debt_ledger
       WHERE business_id = ?`,
      businessId
    ),
  ]);

  return {
    businessId: biz.id,
    businessName: biz.name,
    businessType: biz.type,
    commissionRate: biz.commissionRate,
    totalSalesAmount: Number(salesAgg?.total_sales ?? 0),
    completedOrdersCount: Number(salesAgg?.completed_count ?? 0),
    totalSystemFeeAccrued: Number(ledgerAgg?.total_accrued ?? 0),
    totalSettledToSystem: Number(ledgerAgg?.total_settled ?? 0),
    currentSystemDebt: Math.max(0, Number(ledgerAgg?.current_debt ?? 0)),
    debtOwnerLabel: 'ZaraMarket Tizimi oldidagi qarzdorlik',
    explanation: `Har bir yakunlangan buyurtma summasining ${biz.commissionRate}% qismi ZaraMarket tizimiga xizmat haqi sifatida qarzdorlikka yoziladi.`,
  };
}

export async function getBusinessDebtLedger(
  businessId: string,
  limit = 50
): Promise<DebtLedgerEntryDto[]> {
  const db = getDb();
  const rows = await db.all<{
    id: string;
    business_id: string;
    order_id: string | null;
    order_number: string | null;
    entry_type: 'COMMISSION_CHARGE' | 'SYSTEM_SETTLEMENT';
    amount: number;
    commission_bps: number;
    order_subtotal: number;
    description: string;
    created_at: string;
  }>(
    `SELECT l.id, l.business_id, l.order_id, o.order_number, l.entry_type,
            l.amount, l.commission_bps, l.order_subtotal, l.description, l.created_at
     FROM system_debt_ledger l
     LEFT JOIN orders o ON o.id = l.order_id
     WHERE l.business_id = ?
     ORDER BY l.created_at DESC
     LIMIT ?`,
    businessId,
    limit
  );

  return rows.map((r) => ({
    id: r.id,
    businessId: r.business_id,
    orderId: r.order_id,
    orderNumber: r.order_number,
    entryType: r.entry_type,
    amount: Number(r.amount),
    commissionRate: bpsToPercent(Number(r.commission_bps)),
    orderSubtotal: Number(r.order_subtotal),
    description: r.description,
    createdAt: r.created_at,
  }));
}

export async function listBusinessReviews(
  businessId: string,
  limit = 15
): Promise<BusinessReviewDto[]> {
  const db = getDb();
  const rows = await db.all<{
    id: string;
    customer_name: string;
    rating: number;
    comment: string;
    created_at: string;
  }>(
    `SELECT r.id, u.full_name as customer_name, r.rating, r.comment, r.created_at
     FROM order_reviews r
     JOIN users u ON u.id = r.customer_id
     WHERE r.business_id = ?
     ORDER BY r.created_at DESC
     LIMIT ?`,
    businessId,
    limit
  );

  return rows.map((r) => ({
    id: r.id,
    customerName: r.customer_name,
    rating: Number(r.rating),
    comment: r.comment,
    createdAt: r.created_at,
  }));
}
