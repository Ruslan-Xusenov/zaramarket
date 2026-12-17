import { getDb } from '../db/database';
import { AuthenticatedUser } from '../middleware/auth';
import { forbidden, notFound } from '../utils/errors';
import { generateId } from '../utils/security';
import {
  BusinessDto,
  CatalogItemDto,
  DebtLedgerEntryDto,
  getBusinessById,
  getBusinessDebtLedger,
  getBusinessDebtSummary,
  listCatalogItems,
  SystemDebtSummaryDto,
} from './businessService';
import { listBusinessOrders, OrderDto, OrderStatus } from './orderService';

export async function listOwnedBusinesses(
  ownerId: string
): Promise<BusinessDto[]> {
  const db = getDb();
  const rows = await db.all<{ id: string }>(
    'SELECT id FROM businesses WHERE owner_id = ? AND is_active = 1 ORDER BY name ASC',
    ownerId
  );

  return Promise.all(rows.map((r) => getBusinessById(r.id, true)));
}

export async function assertBusinessAccess(
  businessId: string,
  actor: AuthenticatedUser
): Promise<BusinessDto> {
  const biz = await getBusinessById(businessId, true);
  if (actor.role === 'ADMIN') return biz;
  if (biz.ownerId !== actor.id) {
    throw forbidden('Bu biznesni boshqarish huquqingiz yo‘q');
  }
  return biz;
}

export async function getPartnerDashboard(
  actor: AuthenticatedUser,
  requestedBusinessId?: string
): Promise<{
  businesses: BusinessDto[];
  selectedBusiness: BusinessDto | null;
  debtSummary: SystemDebtSummaryDto | null;
  recentLedger: DebtLedgerEntryDto[];
  activeOrdersCount: number;
}> {
  const businesses = await listOwnedBusinesses(actor.id);
  const selected = requestedBusinessId
    ? businesses.find((b) => b.id === requestedBusinessId) ?? null
    : businesses[0] ?? null;

  if (requestedBusinessId && !selected && actor.role !== 'ADMIN') {
    throw forbidden('Bu biznesga kirish huquqingiz yo‘q');
  }

  if (!selected) {
    return {
      businesses,
      selectedBusiness: null,
      debtSummary: null,
      recentLedger: [],
      activeOrdersCount: 0,
    };
  }

  const db = getDb();
  const [activeCountRow, debtSummary, recentLedger] = await Promise.all([
    db.get<{ cnt: number }>(
      `SELECT COUNT(*) as cnt FROM orders
       WHERE business_id = ? AND status IN ('PENDING', 'ACCEPTED', 'PREPARING', 'DELIVERING')`,
      selected.id
    ),
    getBusinessDebtSummary(selected.id),
    getBusinessDebtLedger(selected.id, 30),
  ]);

  return {
    businesses,
    selectedBusiness: selected,
    debtSummary,
    recentLedger,
    activeOrdersCount: Number(activeCountRow?.cnt ?? 0),
  };
}

export async function getPartnerOrders(
  actor: AuthenticatedUser,
  businessId: string,
  status?: OrderStatus
): Promise<OrderDto[]> {
  await assertBusinessAccess(businessId, actor);
  return listBusinessOrders(businessId, status);
}

export async function getPartnerCatalog(
  actor: AuthenticatedUser,
  businessId: string
): Promise<CatalogItemDto[]> {
  await assertBusinessAccess(businessId, actor);
  return listCatalogItems(businessId, true);
}

export async function createCatalogItem(
  actor: AuthenticatedUser,
  businessId: string,
  input: {
    categoryName: string;
    name: string;
    description: string;
    price: number;
    unit: string;
    stockQty?: number | null;
    prepMinutes: number;
    imageUrl?: string | null;
    isAvailable: boolean;
  }
): Promise<CatalogItemDto> {
  await assertBusinessAccess(businessId, actor);
  const db = getDb();
  const id = generateId();
  const now = new Date().toISOString();
  const cleanImageUrl =
    input.imageUrl && input.imageUrl.trim().length > 0
      ? input.imageUrl.trim()
      : null;

  await db.run(
    `INSERT INTO catalog_items (
      id, business_id, category_name, name, description, price, unit, stock_qty, prep_minutes, image_url, is_available, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    businessId,
    input.categoryName.trim(),
    input.name.trim(),
    input.description.trim(),
    input.price,
    input.unit.trim(),
    input.stockQty ?? null,
    input.prepMinutes,
    cleanImageUrl,
    input.isAvailable ? 1 : 0,
    now,
    now
  );

  return {
    id,
    businessId,
    categoryName: input.categoryName.trim(),
    name: input.name.trim(),
    description: input.description.trim(),
    price: input.price,
    unit: input.unit.trim(),
    stockQty: input.stockQty ?? null,
    prepMinutes: input.prepMinutes,
    imageUrl: cleanImageUrl,
    isAvailable: input.isAvailable,
  };
}

export async function updateCatalogItem(
  actor: AuthenticatedUser,
  businessId: string,
  itemId: string,
  input: Partial<{
    categoryName: string;
    name: string;
    description: string;
    price: number;
    unit: string;
    stockQty: number | null;
    prepMinutes: number;
    imageUrl: string | null;
    isAvailable: boolean;
  }>
): Promise<CatalogItemDto> {
  await assertBusinessAccess(businessId, actor);
  const db = getDb();

  const existing = await db.get<{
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
    'SELECT * FROM catalog_items WHERE id = ? AND business_id = ?',
    itemId,
    businessId
  );

  if (!existing) {
    throw notFound('Mahsulot yoki menyu bandi topilmadi');
  }

  const nextImageUrl =
    input.imageUrl !== undefined
      ? input.imageUrl && input.imageUrl.trim().length > 0
        ? input.imageUrl.trim()
        : null
      : existing.image_url;

  const next = {
    categoryName: input.categoryName?.trim() ?? existing.category_name,
    name: input.name?.trim() ?? existing.name,
    description: input.description?.trim() ?? existing.description,
    price: input.price ?? Number(existing.price),
    unit: input.unit?.trim() ?? existing.unit,
    stockQty:
      input.stockQty !== undefined
        ? input.stockQty
        : existing.stock_qty !== null
          ? Number(existing.stock_qty)
          : null,
    prepMinutes: input.prepMinutes ?? Number(existing.prep_minutes),
    imageUrl: nextImageUrl,
    isAvailable:
      input.isAvailable !== undefined
        ? input.isAvailable
        : Number(existing.is_available) === 1,
  };

  await db.run(
    `UPDATE catalog_items
     SET category_name = ?, name = ?, description = ?, price = ?, unit = ?,
         stock_qty = ?, prep_minutes = ?, image_url = ?, is_available = ?, updated_at = ?
     WHERE id = ? AND business_id = ?`,
    next.categoryName,
    next.name,
    next.description,
    next.price,
    next.unit,
    next.stockQty,
    next.prepMinutes,
    next.imageUrl,
    next.isAvailable ? 1 : 0,
    new Date().toISOString(),
    itemId,
    businessId
  );

  return {
    id: itemId,
    businessId,
    ...next,
  };
}

export async function deleteCatalogItem(
  actor: AuthenticatedUser,
  businessId: string,
  itemId: string
): Promise<void> {
  await assertBusinessAccess(businessId, actor);
  const db = getDb();
  const res = await db.run(
    'DELETE FROM catalog_items WHERE id = ? AND business_id = ?',
    itemId,
    businessId
  );

  if (res.changes === 0) {
    throw notFound('Mahsulot yoki menyu bandi topilmadi');
  }
}

export async function toggleBusinessOpenStatus(
  actor: AuthenticatedUser,
  businessId: string,
  isOpen: boolean
): Promise<BusinessDto> {
  await assertBusinessAccess(businessId, actor);
  const db = getDb();
  await db.run(
    'UPDATE businesses SET is_open = ?, updated_at = ? WHERE id = ?',
    isOpen ? 1 : 0,
    new Date().toISOString(),
    businessId
  );
  return getBusinessById(businessId, true);
}

export async function updatePartnerBusinessProfile(
  actor: AuthenticatedUser,
  businessId: string,
  input: Partial<{
    description: string;
    address: string;
    phone: string;
    imageUrl: string | null;
    telegramChatId: string | null;
    isOpen: boolean;
  }>
): Promise<BusinessDto> {
  const existing = await assertBusinessAccess(businessId, actor);
  const db = getDb();

  const nextImageUrl =
    input.imageUrl !== undefined
      ? input.imageUrl && input.imageUrl.trim().length > 0
        ? input.imageUrl.trim()
        : null
      : existing.imageUrl;

  const nextTelegramChatId =
    input.telegramChatId !== undefined
      ? input.telegramChatId && input.telegramChatId.trim().length > 0
        ? input.telegramChatId.trim()
        : null
      : existing.telegramChatId;

  await db.run(
    `UPDATE businesses
     SET description = ?, address = ?, phone = ?, image_url = ?, telegram_chat_id = ?, is_open = ?, updated_at = ?
     WHERE id = ?`,
    input.description?.trim() ?? existing.description,
    input.address?.trim() ?? existing.address,
    input.phone?.trim() ?? existing.phone,
    nextImageUrl,
    nextTelegramChatId,
    input.isOpen !== undefined ? (input.isOpen ? 1 : 0) : existing.isOpen ? 1 : 0,
    new Date().toISOString(),
    businessId
  );

  return getBusinessById(businessId, true);
}
