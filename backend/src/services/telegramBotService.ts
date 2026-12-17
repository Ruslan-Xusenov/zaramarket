import { env } from '../config/env';
import { getDb } from '../db/database';
import { AuthenticatedUser } from '../middleware/auth';
import { OrderStatus, transitionOrderStatus } from './orderService';
import { forbidden } from '../utils/errors';
import { UserRole } from '../utils/security';
import { answerTelegramCallback, sendTelegramMessage } from '../utils/telegram';

export interface TelegramUpdate {
  update_id?: number;
  message?: {
    text?: string;
    chat?: { id?: number | string; type?: string };
  };
  callback_query?: {
    id?: string;
    data?: string;
    message?: { chat?: { id?: number | string } };
  };
}

/**
 * Handle an incoming Telegram Bot update (shared across production webhook and local long-polling).
 * Throws ForbiddenError for unauthorized callback chats so the webhook endpoint returns 403.
 */
export async function handleTelegramUpdate(
  update: TelegramUpdate
): Promise<void> {
  const msg = update?.message;
  if (msg?.chat?.id !== undefined && msg.text) {
    const chatId = String(msg.chat.id);
    const trimmed = msg.text.trim();
    if (trimmed.startsWith('/start') || trimmed.startsWith('/id')) {
      const isAdmin = Boolean(env.telegram.adminChatId) && chatId === env.telegram.adminChatId;
      await sendTelegramMessage({
        chatId,
        text:
          `👋 <b>ZaraMarket Hamkor Boti</b>\n\n` +
          `Sizning Telegram Chat ID: <code>${chatId}</code>\n` +
          (isAdmin
            ? `✅ Bu chat <b>Admin xabarnomalari</b> uchun ulangan.`
            : `Ushbu ID ni ilovadagi <b>Hamkor kabineti → Telegram bot</b> bo‘limiga kiriting va buyurtmalarni darhol qabul qiling.`),
      });
    }
    return;
  }

  const cb = update?.callback_query;
  if (!cb?.data || !cb.message?.chat?.id) {
    return;
  }

  const match = cb.data.match(
    /^ord:([a-f0-9-]+):(ACCEPTED|PREPARING|DELIVERING|COMPLETED|CANCELLED)$/
  );
  if (!match) {
    if (cb.id) await answerTelegramCallback(cb.id, 'Noma’lum buyruq');
    return;
  }

  const orderId = match[1]!;
  const nextStatus = match[2] as OrderStatus;
  const chatId = String(cb.message.chat.id);

  const db = getDb();
  const orderMeta = await db.get<{
    owner_id: string | null;
    telegram_chat_id: string | null;
  }>(
    `SELECT b.owner_id, b.telegram_chat_id
     FROM orders o
     JOIN businesses b ON b.id = o.business_id
     WHERE o.id = ?`,
    orderId
  );
  if (!orderMeta) {
    if (cb.id) await answerTelegramCallback(cb.id, 'Buyurtma topilmadi');
    return;
  }

  const isAdminChat =
    Boolean(env.telegram.adminChatId) && chatId === env.telegram.adminChatId;
  const isBizChat =
    Boolean(orderMeta.telegram_chat_id) &&
    chatId === orderMeta.telegram_chat_id;
  if (!isAdminChat && !isBizChat) {
    throw forbidden('Ushbu Telegram chat buyurtmani boshqarish huquqiga ega emas');
  }

  let actorRow:
    | {
        id: string;
        full_name: string;
        phone: string;
        email: string | null;
        role: UserRole;
        is_active: number;
      }
    | undefined;

  if (isAdminChat) {
    actorRow = await db.get(
      `SELECT id, full_name, phone, email, role, is_active FROM users WHERE role = 'ADMIN' AND is_active = 1 LIMIT 1`
    );
  } else if (orderMeta.owner_id) {
    actorRow = await db.get(
      `SELECT id, full_name, phone, email, role, is_active FROM users WHERE id = ? AND is_active = 1`,
      orderMeta.owner_id
    );
  }

  if (!actorRow) {
    throw forbidden('Mas’ul hisob topilmadi');
  }

  const actor: AuthenticatedUser = {
    id: actorRow.id,
    fullName: actorRow.full_name,
    phone: actorRow.phone,
    email: actorRow.email,
    role: actorRow.role,
    isActive: actorRow.is_active === 1,
  };

  try {
    await transitionOrderStatus(orderId, actor, nextStatus);
    if (cb.id) {
      await answerTelegramCallback(cb.id, `Holat yangilandi: ${nextStatus}`);
    }
  } catch (err) {
    if (cb.id) {
      await answerTelegramCallback(cb.id, (err as Error).message);
    }
  }
}

/**
 * Start Telegram long-polling when bot token is configured and no HTTPS webhook URL is active.
 * Returns a stop function for graceful shutdown.
 */
export async function startTelegramPollingIfNoWebhook(logger?: {
  info: (msg: string) => void;
  warn: (msg: string) => void;
}): Promise<() => void> {
  if (env.isTest || !env.telegram.isEnabled) {
    return () => undefined;
  }

  try {
    const infoRes = await fetch(
      `https://api.telegram.org/bot${env.telegram.botToken}/getWebhookInfo`
    );
    const info = (await infoRes.json()) as {
      ok?: boolean;
      result?: { url?: string };
    };
    if (info?.ok && info.result?.url) {
      logger?.info(`Telegram webhook faol (${info.result.url}); polling o‘chirilgan.`);
      return () => undefined;
    }
  } catch {
    logger?.warn('Telegram getWebhookInfo tekshirib bo‘lmadi; polling o‘tkazib yuborildi.');
    return () => undefined;
  }

  let stopped = false;
  let activeController: AbortController | null = null;
  let offset = 0;

  logger?.info('Telegram bot long-polling ishga tushdi (@zaraamarketbot).');

  void (async () => {
    while (!stopped) {
      activeController = new AbortController();
      const timeoutId = setTimeout(() => activeController?.abort(), 30000);
      try {
        const res = await fetch(
          `https://api.telegram.org/bot${env.telegram.botToken}/getUpdates?offset=${offset}&timeout=25&allowed_updates=${encodeURIComponent(
            JSON.stringify(['message', 'callback_query'])
          )}`,
          { signal: activeController.signal }
        );
        const data = (await res.json()) as {
          ok?: boolean;
          result?: TelegramUpdate[];
        };
        if (data?.ok && Array.isArray(data.result)) {
          for (const upd of data.result) {
            if (typeof upd.update_id === 'number') {
              offset = Math.max(offset, upd.update_id + 1);
            }
            try {
              await handleTelegramUpdate(upd);
            } catch (err) {
              // Unauthorized callback taps from polling are answered cleanly without crashing loop
              if (upd.callback_query?.id) {
                await answerTelegramCallback(
                  upd.callback_query.id,
                  (err as Error).message
                );
              }
            }
          }
        }
      } catch {
        if (!stopped) {
          await new Promise((r) => setTimeout(r, 3000));
        }
      } finally {
        clearTimeout(timeoutId);
      }
    }
  })();

  return () => {
    stopped = true;
    activeController?.abort();
  };
}
