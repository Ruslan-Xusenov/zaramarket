import { getDb } from '../db/database';

export interface ExpoPushPayload {
  to: string;
  title: string;
  body: string;
  sound?: 'default';
  channelId?: string;
  data?: Record<string, string>;
}

type PushSender = (messages: ExpoPushPayload[]) => Promise<void>;

let testPushSender: PushSender | null = null;

export function setPushSenderForTesting(sender: PushSender | null): void {
  testPushSender = sender;
}

const STATUS_UZ_PUSH: Record<
  string,
  { title: string; bodyPrefix: string }
> = {
  ACCEPTED: {
    title: '✅ Buyurtma qabul qilindi',
    bodyPrefix: 'buyurtmangizni qabul qildi',
  },
  PREPARING: {
    title: '🍳 Tayyorlanmoqda',
    bodyPrefix: 'buyurtmangizni tayyorlashni boshladi',
  },
  DELIVERING: {
    title: '🚚 Kuryer yo‘lga chiqdi',
    bodyPrefix: 'buyurtmangizni yetkazib bermoqda',
  },
  COMPLETED: {
    title: '🏁 Buyurtma yakunlandi',
    bodyPrefix: 'buyurtmangiz yetkazildi. Baho berishingiz mumkin!',
  },
  CANCELLED: {
    title: '❌ Buyurtma bekor qilindi',
    bodyPrefix: 'buyurtmangiz bekor qilindi',
  },
};

/**
 * Send push notifications to all registered devices for a list of user IDs.
 * Silently removes unregistered device tokens and never throws on transient errors.
 */
export async function sendPushToUsers(
  userIds: string[],
  message: Omit<ExpoPushPayload, 'to'>
): Promise<void> {
  const uniqueIds = Array.from(new Set(userIds.filter(Boolean)));
  if (uniqueIds.length === 0) return;

  const db = getDb();
  const placeholders = uniqueIds.map(() => '?').join(',');
  const rows = await db.all<{ token: string }>(
    `SELECT DISTINCT token FROM push_tokens WHERE user_id IN (${placeholders})`,
    ...uniqueIds
  );

  if (rows.length === 0) return;

  const payloads: ExpoPushPayload[] = rows.map((r) => ({
    to: r.token,
    sound: 'default',
    channelId: 'orders',
    ...message,
  }));

  if (testPushSender) {
    await testPushSender(payloads);
    return;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payloads),
      signal: controller.signal,
    });

    if (!res.ok) return;
    const json = (await res.json()) as {
      data?: Array<{
        status?: string;
        details?: { error?: string };
      }>;
    };

    if (Array.isArray(json.data)) {
      const deadTokens: string[] = [];
      json.data.forEach((ticket, idx) => {
        if (
          ticket?.status === 'error' &&
          ticket.details?.error === 'DeviceNotRegistered' &&
          payloads[idx]?.to
        ) {
          deadTokens.push(payloads[idx]!.to);
        }
      });
      if (deadTokens.length > 0) {
        const deadPh = deadTokens.map(() => '?').join(',');
        await db.run(
          `DELETE FROM push_tokens WHERE token IN (${deadPh})`,
          ...deadTokens
        );
      }
    }
  } catch {
    // Non-blocking push delivery
  } finally {
    clearTimeout(timer);
  }
}

export async function notifyPartnerNewOrderPush(params: {
  orderId: string;
  orderNumber: string;
  businessName: string;
  ownerId: string | null;
  totalAmount: number;
}): Promise<void> {
  const db = getDb();
  const admins = await db.all<{ id: string }>(
    `SELECT id FROM users WHERE role = 'ADMIN' AND is_active = 1`
  );
  const targetUserIds = [
    ...(params.ownerId ? [params.ownerId] : []),
    ...admins.map((a) => a.id),
  ];
  await sendPushToUsers(targetUserIds, {
    title: `🔔 Yangi buyurtma #${params.orderNumber}`,
    body: `${params.businessName} · ${Math.round(params.totalAmount).toLocaleString('uz-UZ')} so‘m`,
    data: {
      type: 'NEW_ORDER',
      orderId: params.orderId,
    },
  });
}

export async function notifyCustomerOrderStatusPush(params: {
  customerId: string;
  orderId: string;
  orderNumber: string;
  businessName: string;
  status: string;
}): Promise<void> {
  const meta = STATUS_UZ_PUSH[params.status];
  if (!meta) return;

  await sendPushToUsers([params.customerId], {
    title: meta.title,
    body: `#${params.orderNumber} · ${params.businessName} ${meta.bodyPrefix}`,
    data: {
      type: 'ORDER_STATUS',
      orderId: params.orderId,
      status: params.status,
    },
  });
}
