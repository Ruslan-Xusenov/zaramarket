import { env } from '../config/env';

export interface TelegramInlineButton {
  text: string;
  callback_data: string;
}

export interface TelegramMessagePayload {
  chatId: string;
  text: string;
  inlineKeyboard?: TelegramInlineButton[][];
}

type TelegramSender = (payload: TelegramMessagePayload) => Promise<void>;

let testSender: TelegramSender | null = null;

export function setTelegramSenderForTesting(sender: TelegramSender | null): void {
  testSender = sender;
}

function formatSom(amount: number): string {
  return `${Math.round(amount).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} so‘m`;
}

export async function sendTelegramMessage(
  payload: TelegramMessagePayload
): Promise<boolean> {
  if (!payload.chatId) return false;

  if (testSender) {
    await testSender(payload);
    return true;
  }

  if (!env.telegram.isEnabled) return false;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(
      `https://api.telegram.org/bot${env.telegram.botToken}/sendMessage`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: payload.chatId,
          text: payload.text,
          parse_mode: 'HTML',
          reply_markup: payload.inlineKeyboard
            ? { inline_keyboard: payload.inlineKeyboard }
            : undefined,
        }),
        signal: controller.signal,
      }
    );
    return res.ok;
  } catch {
    // Non-blocking notification: never fail order placement if Telegram API is temporarily unreachable
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export async function answerTelegramCallback(
  callbackQueryId: string,
  text: string
): Promise<void> {
  if (testSender || env.isTest || !env.telegram.isEnabled || !callbackQueryId) {
    return;
  }
  try {
    await fetch(
      `https://api.telegram.org/bot${env.telegram.botToken}/answerCallbackQuery`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          callback_query_id: callbackQueryId,
          text,
          show_alert: false,
        }),
      }
    );
  } catch {
    // Ignore callback answer errors
  }
}

export async function notifyNewOrder(params: {
  orderId: string;
  orderNumber: string;
  businessName: string;
  businessType: 'SHOP' | 'CAFE' | 'SERVICE';
  businessTelegramChatId?: string | null;
  customerName: string;
  customerPhone: string;
  deliveryAddress: string;
  items: Array<{ itemName: string; quantity: number; lineTotal: number }>;
  totalAmount: number;
  promoCode?: string | null;
  discountAmount: number;
}): Promise<void> {
  const targets = new Set<string>();
  if (params.businessTelegramChatId?.trim()) {
    targets.add(params.businessTelegramChatId.trim());
  }
  if (env.telegram.adminChatId) {
    targets.add(env.telegram.adminChatId);
  }
  if (targets.size === 0) return;

  const lines = params.items
    .map((i) => `• ${i.itemName} × ${i.quantity} = ${formatSom(i.lineTotal)}`)
    .join('\n');

  const promoLine =
    params.promoCode && params.discountAmount > 0
      ? `\n🏷 Promokod: <b>${params.promoCode}</b> (-${formatSom(params.discountAmount)})`
      : '';

  const text =
    `🔔 <b>Yangi buyurtma #${params.orderNumber}</b>\n` +
    `🏪 Biznes: <b>${params.businessName}</b>\n` +
    `👤 Mijoz: ${params.customerName} (${params.customerPhone})\n` +
    `📍 Manzil: ${params.deliveryAddress}\n\n` +
    `${lines}${promoLine}\n\n` +
    `💰 <b>Jami: ${formatSom(params.totalAmount)}</b>`;

  const inlineKeyboard: TelegramInlineButton[][] = [
    [
      { text: '✅ Qabul qilish', callback_data: `ord:${params.orderId}:ACCEPTED` },
      { text: '❌ Rad etish', callback_data: `ord:${params.orderId}:CANCELLED` },
    ],
  ];

  await Promise.all(
    Array.from(targets).map((chatId) =>
      sendTelegramMessage({ chatId, text, inlineKeyboard })
    )
  );
}

export async function notifyOrderStatusChanged(params: {
  orderId: string;
  orderNumber: string;
  businessName: string;
  businessType: 'SHOP' | 'CAFE' | 'SERVICE';
  businessTelegramChatId?: string | null;
  status: string;
  totalAmount: number;
}): Promise<void> {
  const targets = new Set<string>();
  if (params.businessTelegramChatId?.trim()) {
    targets.add(params.businessTelegramChatId.trim());
  }
  if (env.telegram.adminChatId) {
    targets.add(env.telegram.adminChatId);
  }
  if (targets.size === 0) return;

  const nextButtons: TelegramInlineButton[] = [];
  if (params.status === 'ACCEPTED') {
    if (params.businessType === 'CAFE') {
      nextButtons.push({
        text: '🍳 Tayyorlash',
        callback_data: `ord:${params.orderId}:PREPARING`,
      });
    }
    nextButtons.push({
      text: '🚚 Yetkazish',
      callback_data: `ord:${params.orderId}:DELIVERING`,
    });
  } else if (params.status === 'PREPARING') {
    nextButtons.push({
      text: '🚚 Yetkazib berish',
      callback_data: `ord:${params.orderId}:DELIVERING`,
    });
  } else if (params.status === 'DELIVERING') {
    nextButtons.push({
      text: '🏁 Yakunlash',
      callback_data: `ord:${params.orderId}:COMPLETED`,
    });
  }

  const text =
    `📦 <b>Buyurtma #${params.orderNumber}</b> (${params.businessName})\n` +
    `Holati: <b>${params.status}</b> · ${formatSom(params.totalAmount)}`;

  await Promise.all(
    Array.from(targets).map((chatId) =>
      sendTelegramMessage({
        chatId,
        text,
        inlineKeyboard: nextButtons.length > 0 ? [nextButtons] : undefined,
      })
    )
  );
}

function escapeTelegramHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export async function notifySupportTicket(params: {
  ticketId: string;
  senderName: string;
  contactPhone: string;
  orderNumber?: string | null;
  subject: string;
  message: string;
}): Promise<void> {
  if (!env.telegram.adminChatId) return;

  const orderLine = params.orderNumber
    ? `🧾 Buyurtma: <b>#${escapeTelegramHtml(params.orderNumber)}</b>\n`
    : '';

  const text =
    `🆘 <b>Yangi murojaat (Support)</b>\n` +
    `👤 Mijoz: ${escapeTelegramHtml(params.senderName || 'Mehmon')}` +
    (params.contactPhone ? ` (${escapeTelegramHtml(params.contactPhone)})` : '') +
    `\n${orderLine}` +
    `📌 Mavzu: <b>${escapeTelegramHtml(params.subject)}</b>\n` +
    `💬 ${escapeTelegramHtml(params.message)}`;

  await sendTelegramMessage({
    chatId: env.telegram.adminChatId,
    text,
  });
}
