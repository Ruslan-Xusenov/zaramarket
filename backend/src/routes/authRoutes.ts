import { FastifyInstance } from 'fastify';
import { env } from '../config/env';
import { authenticate } from '../middleware/auth';
import {
  createUserAddressSchema,
  deleteAccountSchema,
  loginSchema,
  refreshSchema,
  registerPushTokenSchema,
  registerSchema,
  unregisterPushTokenSchema,
  updateUserAddressSchema,
} from '../schemas/validation';
import {
  deleteOwnAccount,
  loginUser,
  registerUser,
  revokeRefreshToken,
  rotateRefreshToken,
} from '../services/authService';
import { getPartnerDashboard } from '../services/partnerService';
import {
  createUserAddress,
  deleteUserAddress,
  listMySupportTickets,
  listUserAddresses,
  removePushToken,
  updateUserAddress,
  upsertPushToken,
} from '../services/userFeaturesService';
import { parseWithSchema } from '../utils/validate';

export async function authRoutes(app: FastifyInstance): Promise<void> {
  const authRateLimit = {
    config: {
      rateLimit: {
        max: env.isTest ? 200 : 20,
        timeWindow: '1 minute',
      },
    },
  };

  app.post('/register', authRateLimit, async (request, reply) => {
    const body = parseWithSchema(registerSchema, request.body);
    const result = await registerUser(body);
    return reply.code(201).send(result);
  });

  app.post('/login', authRateLimit, async (request, reply) => {
    const body = parseWithSchema(loginSchema, request.body);
    const result = await loginUser(body);
    return reply.send(result);
  });

  app.post('/refresh', authRateLimit, async (request, reply) => {
    const body = parseWithSchema(refreshSchema, request.body);
    const result = await rotateRefreshToken(body.refreshToken);
    return reply.send(result);
  });

  app.post('/logout', async (request, reply) => {
    const body = parseWithSchema(refreshSchema, request.body);
    await revokeRefreshToken(body.refreshToken);
    return reply.send({ ok: true });
  });

  app.delete('/me', { preHandler: [authenticate] }, async (request) => {
    const body = parseWithSchema(deleteAccountSchema, request.body);
    return deleteOwnAccount(request.authUser!.id, body.password);
  });

  app.get('/me', { preHandler: [authenticate] }, async (request) => {
    const user = request.authUser!;
    let partnerOverview = null;
    if (user.role === 'SELLER' || user.role === 'CAFE') {
      partnerOverview = await getPartnerDashboard(user);
    }

    return {
      user: {
        id: user.id,
        fullName: user.fullName,
        phone: user.phone,
        email: user.email,
        role: user.role,
      },
      partnerOverview,
    };
  });

  app.get('/demo-config', async () => {
    return {
      allowDemoShortcuts: env.allowDemoAccounts,
    };
  });

  // --- Saved User Addresses ---
  app.get('/me/addresses', { preHandler: [authenticate] }, async (request) => {
    return { addresses: await listUserAddresses(request.authUser!.id) };
  });

  app.post(
    '/me/addresses',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const body = parseWithSchema(createUserAddressSchema, request.body);
      const address = await createUserAddress(request.authUser!.id, body);
      return reply.code(201).send({ address });
    }
  );

  app.patch(
    '/me/addresses/:id',
    { preHandler: [authenticate] },
    async (request) => {
      const { id } = request.params as { id: string };
      const body = parseWithSchema(updateUserAddressSchema, request.body);
      const address = await updateUserAddress(request.authUser!.id, id, body);
      return { address };
    }
  );

  app.delete(
    '/me/addresses/:id',
    { preHandler: [authenticate] },
    async (request) => {
      const { id } = request.params as { id: string };
      await deleteUserAddress(request.authUser!.id, id);
      return { ok: true };
    }
  );

  // --- Push Notification Device Tokens ---
  app.post(
    '/me/push-token',
    { preHandler: [authenticate] },
    async (request) => {
      const body = parseWithSchema(registerPushTokenSchema, request.body);
      await upsertPushToken(request.authUser!.id, body);
      return { ok: true };
    }
  );

  app.delete(
    '/me/push-token',
    { preHandler: [authenticate] },
    async (request) => {
      const body = parseWithSchema(unregisterPushTokenSchema, request.body);
      await removePushToken(request.authUser!.id, body.token);
      return { ok: true };
    }
  );

  // --- My Support Tickets ---
  app.get(
    '/me/support-tickets',
    { preHandler: [authenticate] },
    async (request) => {
      return { tickets: await listMySupportTickets(request.authUser!.id) };
    }
  );
}
