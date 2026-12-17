import { buildApp } from './app';
import { env } from './config/env';
import { closeDb, getDb } from './db/database';
import { runMigrations } from './db/schema';
import { seedDatabaseIfEmpty } from './db/seed';
import { startTelegramPollingIfNoWebhook } from './services/telegramBotService';

async function main() {
  const db = getDb();
  await runMigrations(db);
  await seedDatabaseIfEmpty(db);

  const app = await buildApp();

  let stopTelegramPolling: () => void = () => undefined;

  const shutdown = async (signal: string) => {
    app.log.info(`Shutting down on ${signal}...`);
    stopTelegramPolling();
    await app.close();
    await closeDb();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  await app.listen({ port: env.port, host: env.host });
  app.log.info(`ZaraMarket API listening on http://${env.host}:${env.port}`);
  stopTelegramPolling = await startTelegramPollingIfNoWebhook(app.log);
}

main().catch((err) => {
  console.error('Failed to start ZaraMarket API:', err);
  process.exit(1);
});
