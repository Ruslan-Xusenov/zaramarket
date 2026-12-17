import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { authenticate, requireRoles } from '../middleware/auth';
import {
  orderStatusSchema,
  transitionOrderSchema,
  updateCatalogItemSchema,
  updatePartnerBusinessSchema,
  upsertCatalogItemSchema,
} from '../schemas/validation';
import {
  getBusinessDebtLedger,
  getBusinessDebtSummary,
} from '../services/businessService';
import { transitionOrderStatus } from '../services/orderService';
import {
  assertBusinessAccess,
  createCatalogItem,
  deleteCatalogItem,
  getPartnerCatalog,
  getPartnerDashboard,
  getPartnerOrders,
  toggleBusinessOpenStatus,
  updateCatalogItem,
  updatePartnerBusinessProfile,
} from '../services/partnerService';
import { handleImageUpload } from '../utils/uploads';
import { parseWithSchema } from '../utils/validate';

const dashboardQuerySchema = z.object({
  businessId: z.string().trim().max(80).optional(),
});

const ordersQuerySchema = z.object({
  status: orderStatusSchema.optional(),
});

const toggleOpenSchema = z.object({
  isOpen: z.boolean(),
});

export async function partnerRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', authenticate);
  app.addHook('preHandler', requireRoles('SELLER', 'CAFE', 'ADMIN'));

  app.post('/upload', { bodyLimit: 10 * 1024 * 1024 }, async (request, reply) => {
    const saved = await handleImageUpload(request);
    return reply.code(201).send(saved);
  });

  app.get('/dashboard', async (request) => {
    const query = parseWithSchema(dashboardQuerySchema, request.query);
    return getPartnerDashboard(request.authUser!, query.businessId);
  });

  app.get('/businesses/:businessId/debt', async (request) => {
    const { businessId } = request.params as { businessId: string };
    await assertBusinessAccess(businessId, request.authUser!);
    const [summary, ledger] = await Promise.all([
      getBusinessDebtSummary(businessId),
      getBusinessDebtLedger(businessId, 100),
    ]);
    return { summary, ledger };
  });

  app.patch('/businesses/:businessId', async (request) => {
    const { businessId } = request.params as { businessId: string };
    const body = parseWithSchema(updatePartnerBusinessSchema, request.body);
    const business = await updatePartnerBusinessProfile(
      request.authUser!,
      businessId,
      body
    );
    return { business };
  });

  app.patch('/businesses/:businessId/open', async (request) => {
    const { businessId } = request.params as { businessId: string };
    const body = parseWithSchema(toggleOpenSchema, request.body);
    const business = await toggleBusinessOpenStatus(
      request.authUser!,
      businessId,
      body.isOpen
    );
    return { business };
  });

  app.get('/businesses/:businessId/orders', async (request) => {
    const { businessId } = request.params as { businessId: string };
    const query = parseWithSchema(ordersQuerySchema, request.query);
    const orders = await getPartnerOrders(
      request.authUser!,
      businessId,
      query.status
    );
    return { orders };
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

  app.get('/businesses/:businessId/catalog', async (request) => {
    const { businessId } = request.params as { businessId: string };
    const items = await getPartnerCatalog(request.authUser!, businessId);
    return { items };
  });

  app.post('/businesses/:businessId/catalog', async (request, reply) => {
    const { businessId } = request.params as { businessId: string };
    const body = parseWithSchema(upsertCatalogItemSchema, request.body);
    const item = await createCatalogItem(request.authUser!, businessId, body);
    return reply.code(201).send({ item });
  });

  app.patch('/businesses/:businessId/catalog/:itemId', async (request) => {
    const { businessId, itemId } = request.params as {
      businessId: string;
      itemId: string;
    };
    const body = parseWithSchema(updateCatalogItemSchema, request.body);
    const item = await updateCatalogItem(
      request.authUser!,
      businessId,
      itemId,
      body
    );
    return { item };
  });

  app.delete('/businesses/:businessId/catalog/:itemId', async (request) => {
    const { businessId, itemId } = request.params as {
      businessId: string;
      itemId: string;
    };
    await deleteCatalogItem(request.authUser!, businessId, itemId);
    return { ok: true };
  });
}
