import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { resolveOptionalAuthUser } from '../middleware/auth';
import {
  businessTypeSchema,
  createSupportTicketSchema,
  promoCodeValidateSchema,
} from '../schemas/validation';
import {
  BusinessDto,
  getBusinessById,
  listBusinesses,
  listBusinessReviews,
  listCatalogItems,
  listPromotions,
  listServiceCategories,
  searchPlatform,
} from '../services/businessService';
import { evaluatePromoCode } from '../services/promoService';
import {
  createSupportTicket,
  getSupportInfo,
} from '../services/userFeaturesService';
import { parseWithSchema } from '../utils/validate';

function sanitizeBusinessForPublic(biz: BusinessDto) {
  return {
    id: biz.id,
    type: biz.type,
    serviceCategoryId: biz.serviceCategoryId,
    serviceCategoryName: biz.serviceCategoryName,
    name: biz.name,
    description: biz.description,
    address: biz.address,
    phone: biz.phone,
    deliveryFee: biz.deliveryFee,
    estimatedMinutes: biz.estimatedMinutes,
    rating: biz.rating,
    imageEmoji: biz.imageEmoji,
    imageUrl: biz.imageUrl,
    accentColor: biz.accentColor,
    isOpen: biz.isOpen,
    isFeatured: biz.isFeatured,
    itemCount: biz.itemCount,
  };
}

const listQuerySchema = z.object({
  type: businessTypeSchema.optional(),
  serviceCategoryId: z.string().trim().max(80).optional(),
  search: z.string().trim().max(100).optional(),
  featuredOnly: z.enum(['true', 'false']).optional(),
});

const searchQuerySchema = z.object({
  q: z.string().trim().min(1).max(100),
});

export async function publicRoutes(app: FastifyInstance): Promise<void> {
  app.get('/home', async () => {
    const [promotions, serviceCategories, featuredRaw] = await Promise.all([
      listPromotions(false),
      listServiceCategories(false),
      listBusinesses({
        featuredOnly: true,
        includeInactive: false,
      }),
    ]);
    const featuredBusinesses = featuredRaw.map(sanitizeBusinessForPublic);

    return {
      promotions,
      featuredBusinesses,
      serviceCategories,
      // Keep grouped subsets of featured businesses for convenience
      shops: featuredBusinesses.filter((b) => b.type === 'SHOP'),
      cafes: featuredBusinesses.filter((b) => b.type === 'CAFE'),
      services: featuredBusinesses.filter((b) => b.type === 'SERVICE'),
    };
  });

  app.get('/promotions', async () => {
    return { promotions: await listPromotions(false) };
  });

  app.get('/service-categories', async () => {
    return {
      categories: await listServiceCategories(false),
    };
  });

  app.get('/businesses', async (request) => {
    const query = parseWithSchema(listQuerySchema, request.query);
    const businesses = (
      await listBusinesses({
        type: query.type,
        serviceCategoryId: query.serviceCategoryId,
        search: query.search,
        featuredOnly: query.featuredOnly === 'true',
        includeInactive: false,
      })
    ).map(sanitizeBusinessForPublic);

    return { businesses };
  });

  app.get('/businesses/:id', async (request) => {
    const { id } = request.params as { id: string };
    const [bizRaw, items, reviews] = await Promise.all([
      getBusinessById(id, false),
      listCatalogItems(id, false),
      listBusinessReviews(id, 15),
    ]);
    const business = sanitizeBusinessForPublic(bizRaw);
    return { business, items, reviews };
  });

  app.post('/promo-codes/validate', async (request) => {
    const body = parseWithSchema(promoCodeValidateSchema, request.body);
    return evaluatePromoCode(body.code, body.subtotal);
  });

  app.get('/search', async (request) => {
    const query = parseWithSchema(searchQuerySchema, request.query);
    const result = await searchPlatform(query.q);
    return {
      businesses: result.businesses.map(sanitizeBusinessForPublic),
      items: result.items,
    };
  });

  app.get('/support-info', async () => {
    return getSupportInfo();
  });

  app.post('/support/tickets', async (request, reply) => {
    const body = parseWithSchema(createSupportTicketSchema, request.body);
    const actor = await resolveOptionalAuthUser(request);
    const ticket = await createSupportTicket(actor, body);
    return reply.code(201).send({ ticket });
  });
}
