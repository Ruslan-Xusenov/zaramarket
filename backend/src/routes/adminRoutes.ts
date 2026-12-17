import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { authenticate, requireRoles } from '../middleware/auth';
import {
  businessTypeSchema,
  createBusinessSchema,
  createPromoCodeSchema,
  createPromotionSchema,
  createServiceCategorySchema,
  orderStatusSchema,
  settleDebtSchema,
  transitionOrderSchema,
  updateBusinessSchema,
  updateCatalogItemSchema,
  updateCommissionSchema,
  updatePromoCodeSchema,
  updatePromotionSchema,
  updateServiceCategorySchema,
  updateSupportTicketSchema,
  upsertCatalogItemSchema,
} from '../schemas/validation';
import {
  createBusiness,
  createPromotion,
  createServiceCategory,
  deleteBusiness,
  deletePromotion,
  deleteServiceCategory,
  getAdminOverview,
  listAdminOrders,
  listAllBusinessDebts,
  listPartnerUsers,
  settleBusinessDebt,
  updateBusiness,
  updateBusinessCommission,
  updatePromotion,
  updateServiceCategory,
} from '../services/adminService';
import {
  getBusinessDebtLedger,
  listBusinesses,
  listCatalogItems,
  listPromotions,
  listServiceCategories,
} from '../services/businessService';
import { transitionOrderStatus } from '../services/orderService';
import {
  createCatalogItem,
  deleteCatalogItem,
  updateCatalogItem,
} from '../services/partnerService';
import {
  createPromoCode,
  deletePromoCode,
  listPromoCodes,
  updatePromoCode,
} from '../services/promoService';
import {
  listAdminSupportTickets,
  replyAdminSupportTicket,
} from '../services/userFeaturesService';
import { handleImageUpload } from '../utils/uploads';
import { parseWithSchema } from '../utils/validate';

const adminBusinessesQuerySchema = z.object({
  type: businessTypeSchema.optional(),
  serviceCategoryId: z.string().trim().max(80).optional(),
  search: z.string().trim().max(100).optional(),
});

const adminOrdersQuerySchema = z.object({
  businessType: businessTypeSchema.optional(),
  status: orderStatusSchema.optional(),
});

export async function adminRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', authenticate);
  app.addHook('preHandler', requireRoles('ADMIN'));

  app.post('/upload', { bodyLimit: 10 * 1024 * 1024 }, async (request, reply) => {
    const saved = await handleImageUpload(request);
    return reply.code(201).send(saved);
  });

  app.get('/overview', async () => {
    return getAdminOverview();
  });

  app.get('/partner-users', async () => {
    return { users: await listPartnerUsers() };
  });

  // --- Service Categories CRUD ---
  app.get('/service-categories', async () => {
    return { categories: await listServiceCategories(true) };
  });

  app.post('/service-categories', async (request, reply) => {
    const body = parseWithSchema(createServiceCategorySchema, request.body);
    const category = await createServiceCategory(request.authUser!, body);
    return reply.code(201).send({ category });
  });

  app.patch('/service-categories/:id', async (request) => {
    const { id } = request.params as { id: string };
    const body = parseWithSchema(updateServiceCategorySchema, request.body);
    const category = await updateServiceCategory(request.authUser!, id, body);
    return { category };
  });

  app.delete('/service-categories/:id', async (request) => {
    const { id } = request.params as { id: string };
    await deleteServiceCategory(request.authUser!, id);
    return { ok: true };
  });

  // --- Businesses CRUD & Commission % ---
  app.get('/businesses', async (request) => {
    const query = parseWithSchema(adminBusinessesQuerySchema, request.query);
    const businesses = await listBusinesses({
      type: query.type,
      serviceCategoryId: query.serviceCategoryId,
      search: query.search,
      includeInactive: true,
    });
    return { businesses };
  });

  app.post('/businesses', async (request, reply) => {
    const body = parseWithSchema(createBusinessSchema, request.body);
    const business = await createBusiness(request.authUser!, body);
    return reply.code(201).send({ business });
  });

  app.patch('/businesses/:id', async (request) => {
    const { id } = request.params as { id: string };
    const body = parseWithSchema(updateBusinessSchema, request.body);
    const business = await updateBusiness(request.authUser!, id, body);
    return { business };
  });

  app.patch('/businesses/:id/commission', async (request) => {
    const { id } = request.params as { id: string };
    const body = parseWithSchema(updateCommissionSchema, request.body);
    const business = await updateBusinessCommission(
      request.authUser!,
      id,
      body.commissionRate
    );
    return { business };
  });

  app.delete('/businesses/:id', async (request) => {
    const { id } = request.params as { id: string };
    const res = await deleteBusiness(request.authUser!, id);
    return { ok: true, ...res };
  });

  // --- Admin Catalog / Services Items CRUD ---
  app.get('/businesses/:id/catalog', async (request) => {
    const { id } = request.params as { id: string };
    return { items: await listCatalogItems(id, true) };
  });

  app.post('/businesses/:id/catalog', async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = parseWithSchema(upsertCatalogItemSchema, request.body);
    const item = await createCatalogItem(request.authUser!, id, body);
    return reply.code(201).send({ item });
  });

  app.patch('/businesses/:id/catalog/:itemId', async (request) => {
    const { id, itemId } = request.params as { id: string; itemId: string };
    const body = parseWithSchema(updateCatalogItemSchema, request.body);
    const item = await updateCatalogItem(request.authUser!, id, itemId, body);
    return { item };
  });

  app.delete('/businesses/:id/catalog/:itemId', async (request) => {
    const { id, itemId } = request.params as { id: string; itemId: string };
    await deleteCatalogItem(request.authUser!, id, itemId);
    return { ok: true };
  });

  // --- Orders Oversight ---
  app.get('/orders', async (request) => {
    const query = parseWithSchema(adminOrdersQuerySchema, request.query);
    return { orders: await listAdminOrders(query) };
  });

  app.patch('/orders/:orderId/status', async (request) => {
    const { orderId } = request.params as { orderId: string };
    const body = parseWithSchema(transitionOrderSchema, request.body);
    const order = await transitionOrderStatus(
      orderId,
      request.authUser!,
      body.status,
      body.cancelReason
    );
    return { order };
  });

  // --- System Debt & Settlements ---
  app.get('/debts', async () => {
    return { debts: await listAllBusinessDebts() };
  });

  app.get('/businesses/:id/ledger', async (request) => {
    const { id } = request.params as { id: string };
    return { ledger: await getBusinessDebtLedger(id, 100) };
  });

  app.post('/businesses/:id/settle-debt', async (request) => {
    const { id } = request.params as { id: string };
    const body = parseWithSchema(settleDebtSchema, request.body);
    const summary = await settleBusinessDebt(
      request.authUser!,
      id,
      body.amount,
      body.description
    );
    return { summary };
  });

  // --- Promotions & News CRUD ---
  app.get('/promotions', async () => {
    return { promotions: await listPromotions(true) };
  });

  app.post('/promotions', async (request, reply) => {
    const body = parseWithSchema(createPromotionSchema, request.body);
    const promotion = await createPromotion(request.authUser!, body);
    return reply.code(201).send({ promotion });
  });

  app.patch('/promotions/:id', async (request) => {
    const { id } = request.params as { id: string };
    const body = parseWithSchema(updatePromotionSchema, request.body);
    const promotion = await updatePromotion(request.authUser!, id, body);
    return { promotion };
  });

  app.delete('/promotions/:id', async (request) => {
    const { id } = request.params as { id: string };
    await deletePromotion(request.authUser!, id);
    return { ok: true };
  });

  // --- Promo Codes CRUD ---
  app.get('/promo-codes', async () => {
    return { promoCodes: await listPromoCodes() };
  });

  app.post('/promo-codes', async (request, reply) => {
    const body = parseWithSchema(createPromoCodeSchema, request.body);
    const promoCode = await createPromoCode(request.authUser!, body);
    return reply.code(201).send({ promoCode });
  });

  app.patch('/promo-codes/:id', async (request) => {
    const { id } = request.params as { id: string };
    const body = parseWithSchema(updatePromoCodeSchema, request.body);
    const promoCode = await updatePromoCode(request.authUser!, id, body);
    return { promoCode };
  });

  app.delete('/promo-codes/:id', async (request) => {
    const { id } = request.params as { id: string };
    await deletePromoCode(request.authUser!, id);
    return { ok: true };
  });

  // --- Customer Support Tickets ---
  app.get('/support-tickets', async () => {
    return { tickets: await listAdminSupportTickets() };
  });

  app.patch('/support-tickets/:id', async (request) => {
    const { id } = request.params as { id: string };
    const body = parseWithSchema(updateSupportTicketSchema, request.body);
    const ticket = await replyAdminSupportTicket(request.authUser!, id, body);
    return { ticket };
  });
}
