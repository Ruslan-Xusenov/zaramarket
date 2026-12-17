import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { authenticate } from '../middleware/auth';
import {
  createOrderReviewSchema,
  createOrderSchema,
} from '../schemas/validation';
import {
  createOrder,
  getOrderByIdForActor,
  listCustomerOrders,
  submitOrderReview,
  transitionOrderStatus,
} from '../services/orderService';
import { parseWithSchema } from '../utils/validate';

const cancelBodySchema = z.object({
  reason: z.string().trim().max(250).optional(),
});

export async function orderRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', authenticate);

  app.get('/', async (request) => {
    const orders = await listCustomerOrders(request.authUser!.id);
    return { orders };
  });

  app.post('/', async (request, reply) => {
    const body = parseWithSchema(createOrderSchema, request.body);
    const order = await createOrder(request.authUser!, body);
    return reply.code(201).send({ order });
  });

  app.get('/:id', async (request) => {
    const { id } = request.params as { id: string };
    const order = await getOrderByIdForActor(id, request.authUser!);
    return { order };
  });

  app.post('/:id/cancel', async (request) => {
    const { id } = request.params as { id: string };
    const body = parseWithSchema(cancelBodySchema, request.body ?? {});
    const order = await transitionOrderStatus(
      id,
      request.authUser!,
      'CANCELLED',
      body.reason ?? 'Foydalanuvchi tomonidan bekor qilindi'
    );
    return { order };
  });

  app.post('/:id/review', async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = parseWithSchema(createOrderReviewSchema, request.body);
    const order = await submitOrderReview(id, request.authUser!, body);
    return reply.code(201).send({ order });
  });
}
