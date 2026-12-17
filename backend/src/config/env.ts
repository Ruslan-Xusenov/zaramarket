import crypto from 'node:crypto';
import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config();

const isProduction = process.env.NODE_ENV === 'production';

function resolveSecret(envKey: string, fallbackSeed: string): string {
  const value = process.env[envKey]?.trim();
  if (value && value.length >= 32) {
    return value;
  }
  if (isProduction) {
    throw new Error(
      `Security error: ${envKey} must be set and at least 32 characters in production.`
    );
  }
  if (value && value.length > 0) {
    return crypto.createHash('sha256').update(value).digest('hex');
  }
  return crypto
    .createHash('sha256')
    .update(`${fallbackSeed}-${process.pid}-zaramarket-dev`)
    .digest('hex');
}

function parseIntEnv(key: string, defaultValue: number): number {
  const raw = process.env[key];
  if (!raw) return defaultValue;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : defaultValue;
}

const databaseUrl = isProduction
  ? process.env.DATABASE_URL?.trim() || ''
  : process.env.NODE_ENV === 'test'
  ? process.env.TEST_DATABASE_URL?.trim() || ''
  : process.env.DATABASE_URL?.trim() || '';

const s3Bucket = process.env.S3_BUCKET?.trim() || '';
const s3AccessKeyId = process.env.S3_ACCESS_KEY_ID?.trim() || '';
const s3SecretAccessKey = process.env.S3_SECRET_ACCESS_KEY?.trim() || '';
const telegramBotToken = process.env.TELEGRAM_BOT_TOKEN?.trim() || '';

export const env = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  isProduction,
  isTest: process.env.NODE_ENV === 'test',
  port: parseIntEnv('PORT', 4000),
  host: process.env.HOST?.trim() || '0.0.0.0',
  jwtAccessSecret: resolveSecret('JWT_ACCESS_SECRET', 'access-secret'),
  jwtRefreshSecret: resolveSecret('JWT_REFRESH_SECRET', 'refresh-secret'),
  jwtAccessTtl: process.env.JWT_ACCESS_TTL?.trim() || '15m',
  jwtRefreshTtlDays: parseIntEnv('JWT_REFRESH_TTL_DAYS', 30),
  databaseUrl,
  dbDialect: (databaseUrl ? 'postgres' : 'sqlite') as 'postgres' | 'sqlite',
  databaseSsl:
    process.env.DATABASE_SSL === 'true' ||
    process.env.DATABASE_SSL === 'require' ||
    process.env.DATABASE_SSL === '1',
  databaseSslRejectUnauthorized:
    process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== 'false',
  databasePoolMax: parseIntEnv('DATABASE_POOL_MAX', 20),
  databasePath: path.resolve(
    process.cwd(),
    process.env.DATABASE_PATH?.trim() || './data/zaramarket.sqlite'
  ),
  uploadsDir: path.resolve(
    process.cwd(),
    process.env.UPLOADS_DIR?.trim() || './data/uploads'
  ),
  s3: {
    isEnabled: Boolean(s3Bucket && s3AccessKeyId && s3SecretAccessKey),
    bucket: s3Bucket,
    region: process.env.S3_REGION?.trim() || 'auto',
    endpoint: process.env.S3_ENDPOINT?.trim() || '',
    accessKeyId: s3AccessKeyId,
    secretAccessKey: s3SecretAccessKey,
    publicBaseUrl:
      process.env.S3_PUBLIC_BASE_URL?.trim().replace(/\/+$/, '') || '',
    keyPrefix:
      process.env.S3_KEY_PREFIX?.trim().replace(/^\/+|\/+$/g, '') || 'uploads',
    forcePathStyle: process.env.S3_FORCE_PATH_STYLE === 'true',
  },
  telegram: {
    isEnabled: Boolean(telegramBotToken),
    botToken: telegramBotToken,
    adminChatId: process.env.TELEGRAM_ADMIN_CHAT_ID?.trim() || '',
    webhookSecret: process.env.TELEGRAM_WEBHOOK_SECRET?.trim() || '',
  },
  support: {
    phone: process.env.SUPPORT_PHONE?.trim() || '+998886288822',
    telegramHandle: (
      process.env.SUPPORT_TELEGRAM?.trim() || '@zaraamarketbot'
    ).replace(/^@?/, '@'),
    workingHours:
      process.env.SUPPORT_HOURS?.trim() || 'Har kuni 09:00 – 23:00',
  },
  corsOrigins: (process.env.CORS_ORIGINS ?? '*')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  allowDemoAccounts:
    process.env.ALLOW_DEMO_ACCOUNTS !== 'false' && !isProduction,
} as const;
