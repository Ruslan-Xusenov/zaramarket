import crypto from 'node:crypto';
import Fastify, { FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import { env } from './config/env';
import { getDb } from './db/database';
import { adminRoutes } from './routes/adminRoutes';
import { authRoutes } from './routes/authRoutes';
import { orderRoutes } from './routes/orderRoutes';
import { partnerRoutes } from './routes/partnerRoutes';
import { publicRoutes } from './routes/publicRoutes';
import { handleTelegramUpdate, TelegramUpdate } from './services/telegramBotService';
import { AppError, forbidden, notFound } from './utils/errors';
import { readUploadedImage } from './utils/uploads';

export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({
    logger: env.isTest
      ? false
      : {
          level: env.isProduction ? 'info' : 'debug',
          redact: ['req.headers.authorization', 'body.password'],
        },
    bodyLimit: 1024 * 1024, // 1 MB JSON body limit
    trustProxy: true,
  });

  await app.register(helmet, {
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  });

  await app.register(cors, {
    origin: env.corsOrigins.includes('*') ? true : env.corsOrigins,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  });

  await app.register(rateLimit, {
    max: env.isTest ? 1000 : 800,
    timeWindow: '1 minute',
  });

  await app.register(multipart, {
    limits: {
      fileSize: 5 * 1024 * 1024, // 5 MB max image upload
      files: 1,
    },
  });

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof AppError) {
      return reply.code(error.statusCode).send({
        error: {
          code: error.code,
          message: error.message,
          details: error.details,
        },
      });
    }

    const fastifyErr = error as { statusCode?: number; code?: string; message?: string };
    if (fastifyErr.statusCode === 429) {
      return reply.code(429).send({
        error: {
          code: 'RATE_LIMITED',
          message: 'So‘rovlar limiti oshib ketdi. Birozdan so‘ng qayta urinib ko‘ring.',
        },
      });
    }
    if (
      fastifyErr.code === 'FST_REQ_FILE_TOO_LARGE' ||
      fastifyErr.code === 'FST_ERR_CTP_BODY_TOO_LARGE'
    ) {
      return reply.code(413).send({
        error: {
          code: 'FILE_TOO_LARGE',
          message: 'Rasm hajmi 5 MB dan oshmasligi kerak.',
        },
      });
    }

    request.log.error(error);
    return reply.code(500).send({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Serverda ichki xatolik yuz berdi',
      },
    });
  });

  app.get('/health', async (_request, reply) => {
    const db = getDb();
    try {
      await db.get('SELECT 1 as ok');
      return {
        ok: true,
        service: 'zaramarket-api',
        db: db.dialect,
        storage: env.s3.isEnabled ? 's3' : 'local',
        timestamp: new Date().toISOString(),
      };
    } catch {
      return reply.code(503).send({
        ok: false,
        service: 'zaramarket-api',
        db: db.dialect,
        timestamp: new Date().toISOString(),
      });
    }
  });

  app.get('/uploads/:filename', async (request, reply) => {
    const { filename } = request.params as { filename: string };
    const { buffer, contentType } = readUploadedImage(filename);
    return reply
      .header('Content-Type', contentType)
      .header('X-Content-Type-Options', 'nosniff')
      .header('Cache-Control', 'public, max-age=31536000, immutable')
      .send(buffer);
  });

  await app.register(authRoutes, { prefix: '/api/v1/auth' });
  await app.register(publicRoutes, { prefix: '/api/v1/discovery' });
  await app.register(orderRoutes, { prefix: '/api/v1/orders' });
  await app.register(partnerRoutes, { prefix: '/api/v1/partner' });
  await app.register(adminRoutes, { prefix: '/api/v1/admin' });

  // Verified Telegram Bot Webhook for inline order actions (Qabul qilish / Tayyor / Yetkazish / Yakunlash)
  app.post('/api/v1/webhooks/telegram/:secret', async (request) => {
    const { secret } = request.params as { secret: string };
    const configuredSecret = env.isTest
      ? process.env.TELEGRAM_WEBHOOK_SECRET?.trim() || env.telegram.webhookSecret
      : env.telegram.webhookSecret;
    if (!configuredSecret) {
      throw notFound('Webhook sozlanmagan');
    }
    const providedBuf = Buffer.from(secret);
    const expectedBuf = Buffer.from(configuredSecret);
    if (
      providedBuf.length !== expectedBuf.length ||
      !crypto.timingSafeEqual(providedBuf, expectedBuf)
    ) {
      throw forbidden('Webhook kaliti yaroqsiz');
    }

    const update = request.body as TelegramUpdate;
    await handleTelegramUpdate(update);

    return { ok: true };
  });

  return app;
}
