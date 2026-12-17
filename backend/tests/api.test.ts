import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { FastifyInstance } from 'fastify';

process.env.NODE_ENV = 'test';
process.env.TELEGRAM_WEBHOOK_SECRET = 'test-tg-webhook-secret';

import { buildApp } from '../src/app';
import { env } from '../src/config/env';
import {
  closeDb,
  getDb,
  openDatabase,
  setDbForTesting,
  translateSqlToPostgres,
} from '../src/db/database';
import { runMigrations } from '../src/db/schema';
import { seedDatabaseIfEmpty } from '../src/db/seed';
import { setPushSenderForTesting } from '../src/utils/pushNotifications';
import { setTelegramSenderForTesting } from '../src/utils/telegram';
import { setObjectStorageForTesting } from '../src/utils/uploads';

let app: FastifyInstance;

async function loginAs(phone: string, password: string) {
  const res = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/login',
    payload: { phone, password },
  });
  assert.equal(res.statusCode, 200);
  return res.json() as {
    accessToken: string;
    refreshToken: string;
    user: { id: string; role: string; phone: string; fullName: string };
  };
}

before(async () => {
  const memDb = openDatabase(':memory:');
  setDbForTesting(memDb);
  await runMigrations(memDb);
  await seedDatabaseIfEmpty(memDb);
  app = await buildApp();
});

after(async () => {
  await app.close();
  await closeDb();
});

test('Auth: register enforces USER role, login verifies password, refresh rotates & prevents reuse', async () => {
  const regRes = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/register',
    payload: {
      fullName: 'Yangi Mijoz',
      phone: '+998901234567',
      password: 'StrongPassword123',
      role: 'ADMIN', // Attempted privilege escalation must be ignored
    },
  });
  assert.equal(regRes.statusCode, 201);
  const regBody = regRes.json();
  assert.equal(regBody.user.role, 'USER');
  assert.ok(regBody.accessToken);
  assert.ok(regBody.refreshToken);

  // Wrong password rejected
  const badLogin = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/login',
    payload: { phone: '+998901234567', password: 'WrongPassword' },
  });
  assert.equal(badLogin.statusCode, 401);

  // Refresh rotation works
  const refreshRes = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/refresh',
    payload: { refreshToken: regBody.refreshToken },
  });
  assert.equal(refreshRes.statusCode, 200);
  const rotated = refreshRes.json();
  assert.notEqual(rotated.refreshToken, regBody.refreshToken);

  // Reusing old refresh token triggers reuse detection (401) and invalidates session
  const reuseRes = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/refresh',
    payload: { refreshToken: regBody.refreshToken },
  });
  assert.equal(reuseRes.statusCode, 401);
  assert.equal(reuseRes.json().error.code, 'TOKEN_REUSE_DETECTED');

  // Even the previously rotated token is now revoked for safety
  const postReuseRes = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/refresh',
    payload: { refreshToken: rotated.refreshToken },
  });
  assert.equal(postReuseRes.statusCode, 401);
});

test('Security & RBAC: blocks unauthorized roles, cross-seller access, and hides internal commission on public discovery', async () => {
  const userAuth = await loginAs('+998900000004', 'User123!');
  const seller2Auth = await loginAs('+998900000005', 'Seller123!');

  // Unauthenticated blocked
  const noAuth = await app.inject({ method: 'GET', url: '/api/v1/orders' });
  assert.equal(noAuth.statusCode, 401);

  // USER blocked from admin & partner endpoints
  const userAdmin = await app.inject({
    method: 'GET',
    url: '/api/v1/admin/overview',
    headers: { authorization: `Bearer ${userAuth.accessToken}` },
  });
  assert.equal(userAdmin.statusCode, 403);

  const userPartner = await app.inject({
    method: 'GET',
    url: '/api/v1/partner/dashboard',
    headers: { authorization: `Bearer ${userAuth.accessToken}` },
  });
  assert.equal(userPartner.statusCode, 403);

  // Seller 2 cannot inspect Seller 1's shop debt or modify Seller 1's catalog
  const crossDebt = await app.inject({
    method: 'GET',
    url: '/api/v1/partner/businesses/biz-shop-1/debt',
    headers: { authorization: `Bearer ${seller2Auth.accessToken}` },
  });
  assert.equal(crossDebt.statusCode, 403);

  // Public discovery hides commissionRate & ownerId
  const publicHome = await app.inject({
    method: 'GET',
    url: '/api/v1/discovery/home',
  });
  assert.equal(publicHome.statusCode, 200);
  const homeBody = publicHome.json();
  assert.ok(homeBody.shops.length > 0);
  assert.equal(homeBody.shops[0].commissionRate, undefined);
  assert.equal(homeBody.shops[0].ownerId, undefined);
});

test('Shop 1% System Debt: order completion adds exact 1% debt to Seller ledger & Admin can settle debt', async () => {
  const adminAuth = await loginAs('+998900000001', 'Admin123!');
  const sellerAuth = await loginAs('+998900000002', 'Seller123!');
  const userAuth = await loginAs('+998900000004', 'User123!');

  // Baseline debt from seed: 1,000 so'm
  const beforeDebtRes = await app.inject({
    method: 'GET',
    url: '/api/v1/partner/businesses/biz-shop-1/debt',
    headers: { authorization: `Bearer ${sellerAuth.accessToken}` },
  });
  assert.equal(beforeDebtRes.statusCode, 200);
  const beforeDebt = beforeDebtRes.json().summary.currentSystemDebt;
  assert.equal(beforeDebt, 1000);
  assert.match(beforeDebtRes.json().summary.debtOwnerLabel, /ZaraMarket/i);

  // User orders 10 x 24,000 = 240,000 so'm from Shop 1 (1% commission = 2,400 so'm)
  const orderRes = await app.inject({
    method: 'POST',
    url: '/api/v1/orders',
    headers: { authorization: `Bearer ${userAuth.accessToken}` },
    payload: {
      businessId: 'biz-shop-1',
      items: [{ catalogItemId: 'itm-s1-1', quantity: 10 }],
      deliveryAddress: 'Toshkent, Amir Temur 10',
      paymentMethod: 'CASH',
    },
  });
  assert.equal(orderRes.statusCode, 201);
  const orderId = orderRes.json().order.id;
  assert.equal(orderRes.json().order.subtotal, 240000);
  assert.equal(orderRes.json().order.commissionAmount, 2400);

  // While PENDING, debt is NOT charged yet
  const pendingDebtRes = await app.inject({
    method: 'GET',
    url: '/api/v1/partner/businesses/biz-shop-1/debt',
    headers: { authorization: `Bearer ${sellerAuth.accessToken}` },
  });
  assert.equal(pendingDebtRes.json().summary.currentSystemDebt, 1000);

  // Seller accepts -> delivers -> completes
  for (const status of ['ACCEPTED', 'DELIVERING', 'COMPLETED']) {
    const trRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/partner/orders/${orderId}/status`,
      headers: { authorization: `Bearer ${sellerAuth.accessToken}` },
      payload: { status },
    });
    assert.equal(trRes.statusCode, 200);
  }

  // Now System Debt must be 1,000 + 2,400 = 3,400 so'm
  const afterDebtRes = await app.inject({
    method: 'GET',
    url: '/api/v1/partner/businesses/biz-shop-1/debt',
    headers: { authorization: `Bearer ${sellerAuth.accessToken}` },
  });
  assert.equal(afterDebtRes.json().summary.currentSystemDebt, 3400);
  assert.equal(afterDebtRes.json().summary.commissionRate, 1);

  // Admin settles 1,400 so'm -> remaining System Debt = 2,000 so'm
  const settleRes = await app.inject({
    method: 'POST',
    url: '/api/v1/admin/businesses/biz-shop-1/settle-debt',
    headers: { authorization: `Bearer ${adminAuth.accessToken}` },
    payload: { amount: 1400, description: 'Naqd to‘lov qabul qilindi' },
  });
  assert.equal(settleRes.statusCode, 200);
  assert.equal(settleRes.json().summary.currentSystemDebt, 2000);
});

test('Cafe Workflow: menu CRUD + accept -> preparing -> delivering -> completed + 10% commission', async () => {
  const cafeAuth = await loginAs('+998900000003', 'Cafe123!');
  const userAuth = await loginAs('+998900000004', 'User123!');

  // Cafe adds new menu item
  const menuRes = await app.inject({
    method: 'POST',
    url: '/api/v1/partner/businesses/biz-cafe-1/catalog',
    headers: { authorization: `Bearer ${cafeAuth.accessToken}` },
    payload: {
      categoryName: 'Shashliklar',
      name: 'Mol go‘shti shashlik',
      description: 'Ko‘mirda pishirilgan',
      price: 30000,
      unit: 'dona',
      prepMinutes: 20,
      isAvailable: true,
    },
  });
  assert.equal(menuRes.statusCode, 201);
  const newItemId = menuRes.json().item.id;

  // User orders 2 x 30,000 = 60,000 so'm (10% cafe commission = 6,000 so'm)
  const orderRes = await app.inject({
    method: 'POST',
    url: '/api/v1/orders',
    headers: { authorization: `Bearer ${userAuth.accessToken}` },
    payload: {
      businessId: 'biz-cafe-1',
      items: [{ catalogItemId: newItemId, quantity: 2 }],
      deliveryAddress: 'Chilonzor 7, 15-uy',
      paymentMethod: 'CARD_ON_DELIVERY',
    },
  });
  assert.equal(orderRes.statusCode, 201);
  const orderId = orderRes.json().order.id;

  // Cafe workflow: ACCEPTED -> PREPARING -> DELIVERING -> COMPLETED
  for (const status of ['ACCEPTED', 'PREPARING', 'DELIVERING', 'COMPLETED']) {
    const stepRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/partner/orders/${orderId}/status`,
      headers: { authorization: `Bearer ${cafeAuth.accessToken}` },
      payload: { status },
    });
    assert.equal(stepRes.statusCode, 200);
    assert.equal(stepRes.json().order.status, status);
  }

  // User checks order status
  const trackRes = await app.inject({
    method: 'GET',
    url: `/api/v1/orders/${orderId}`,
    headers: { authorization: `Bearer ${userAuth.accessToken}` },
  });
  assert.equal(trackRes.statusCode, 200);
  assert.equal(trackRes.json().order.status, 'COMPLETED');

  // Cafe System Debt reflects 6,000 so'm
  const cafeDebtRes = await app.inject({
    method: 'GET',
    url: '/api/v1/partner/businesses/biz-cafe-1/debt',
    headers: { authorization: `Bearer ${cafeAuth.accessToken}` },
  });
  assert.equal(cafeDebtRes.json().summary.currentSystemDebt, 6000);
});

test('Admin Services CRUD & % Assignment + User Booking + Stock Restoration on Cancel', async () => {
  const adminAuth = await loginAs('+998900000001', 'Admin123!');
  const userAuth = await loginAs('+998900000004', 'User123!');

  // Admin creates a new Service Category
  const catRes = await app.inject({
    method: 'POST',
    url: '/api/v1/admin/service-categories',
    headers: { authorization: `Bearer ${adminAuth.accessToken}` },
    payload: {
      name: 'Texnika ta’mirlash',
      description: 'Telefon va noutbuk ta’miri',
      icon: 'construct-outline',
      sortOrder: 5,
    },
  });
  assert.equal(catRes.statusCode, 201);
  const catId = catRes.json().category.id;

  // Admin creates a Service Business with 4% commission
  const bizRes = await app.inject({
    method: 'POST',
    url: '/api/v1/admin/businesses',
    headers: { authorization: `Bearer ${adminAuth.accessToken}` },
    payload: {
      type: 'SERVICE',
      serviceCategoryId: catId,
      name: 'ProFix Ustaxona',
      description: 'Tezkor texnika xizmati',
      address: 'Toshkent, Novza 3',
      phone: '+998907778899',
      commissionRate: 4,
      deliveryFee: 0,
      estimatedMinutes: 60,
      imageEmoji: '🛠️',
      accentColor: '#E0F2FE',
    },
  });
  assert.equal(bizRes.statusCode, 201);
  const svcBizId = bizRes.json().business.id;
  assert.equal(bizRes.json().business.commissionRate, 4);

  // Admin updates commission rate to 5%
  const commRes = await app.inject({
    method: 'PATCH',
    url: `/api/v1/admin/businesses/${svcBizId}/commission`,
    headers: { authorization: `Bearer ${adminAuth.accessToken}` },
    payload: { commissionRate: 5 },
  });
  assert.equal(commRes.statusCode, 200);
  assert.equal(commRes.json().business.commissionRate, 5);

  // Admin adds service tariff
  const itemRes = await app.inject({
    method: 'POST',
    url: `/api/v1/admin/businesses/${svcBizId}/catalog`,
    headers: { authorization: `Bearer ${adminAuth.accessToken}` },
    payload: {
      categoryName: 'Diagnostika',
      name: 'Noutbuk profilaktika',
      description: 'Tozalash va termopasta almashtirish',
      price: 120000,
      unit: 'xizmat',
      prepMinutes: 45,
      isAvailable: true,
    },
  });
  assert.equal(itemRes.statusCode, 201);
  const svcItemId = itemRes.json().item.id;

  // User orders the service
  const svcOrderRes = await app.inject({
    method: 'POST',
    url: '/api/v1/orders',
    headers: { authorization: `Bearer ${userAuth.accessToken}` },
    payload: {
      businessId: svcBizId,
      items: [{ catalogItemId: svcItemId, quantity: 1 }],
      deliveryAddress: 'ProFix filiali',
      scheduledFor: 'Bugun 18:00',
      paymentMethod: 'CASH',
    },
  });
  assert.equal(svcOrderRes.statusCode, 201);
  assert.equal(svcOrderRes.json().order.commissionAmount, 6000); // 5% of 120,000

  // Verify user cancelling a PENDING shop order restores stock
  const beforeShop = await app.inject({
    method: 'GET',
    url: '/api/v1/discovery/businesses/biz-shop-2',
  });
  const headphoneBefore = beforeShop
    .json()
    .items.find((i: { id: string }) => i.id === 'itm-s2-2').stockQty;

  const shopOrderRes = await app.inject({
    method: 'POST',
    url: '/api/v1/orders',
    headers: { authorization: `Bearer ${userAuth.accessToken}` },
    payload: {
      businessId: 'biz-shop-2',
      items: [{ catalogItemId: 'itm-s2-2', quantity: 2 }],
      deliveryAddress: 'Toshkent, Sebzor',
      paymentMethod: 'CASH',
    },
  });
  assert.equal(shopOrderRes.statusCode, 201);
  const shopOrderId = shopOrderRes.json().order.id;

  const duringShop = await app.inject({
    method: 'GET',
    url: '/api/v1/discovery/businesses/biz-shop-2',
  });
  const headphoneDuring = duringShop
    .json()
    .items.find((i: { id: string }) => i.id === 'itm-s2-2').stockQty;
  assert.equal(headphoneDuring, headphoneBefore - 2);

  const cancelRes = await app.inject({
    method: 'POST',
    url: `/api/v1/orders/${shopOrderId}/cancel`,
    headers: { authorization: `Bearer ${userAuth.accessToken}` },
    payload: { reason: 'Fikrim o‘zgardi' },
  });
  assert.equal(cancelRes.statusCode, 200);
  assert.equal(cancelRes.json().order.status, 'CANCELLED');

  const afterShop = await app.inject({
    method: 'GET',
    url: '/api/v1/discovery/businesses/biz-shop-2',
  });
  const headphoneAfter = afterShop
    .json()
    .items.find((i: { id: string }) => i.id === 'itm-s2-2').stockQty;
  assert.equal(headphoneAfter, headphoneBefore);
});

test('Home Curation & Promotions CRUD: Home returns only Admin-featured businesses + promotions; rest in /businesses', async () => {
  const adminAuth = await loginAs('+998900000001', 'Admin123!');
  const userAuth = await loginAs('+998900000004', 'User123!');

  // Non-admin cannot create promotion
  const userPromoAttempt = await app.inject({
    method: 'POST',
    url: '/api/v1/admin/promotions',
    headers: { authorization: `Bearer ${userAuth.accessToken}` },
    payload: { kind: 'PROMO', title: 'Hack Promo' },
  });
  assert.equal(userPromoAttempt.statusCode, 403);

  // Home returns featured businesses (2 seeded) while /businesses returns all (>= 6)
  const homeRes = await app.inject({ method: 'GET', url: '/api/v1/discovery/home' });
  assert.equal(homeRes.statusCode, 200);
  const home = homeRes.json();
  assert.ok(home.promotions.length >= 3);
  assert.equal(home.featuredBusinesses.length, 2);
  assert.ok(home.featuredBusinesses.every((b: { isFeatured: boolean }) => b.isFeatured));

  const allRes = await app.inject({ method: 'GET', url: '/api/v1/discovery/businesses' });
  assert.equal(allRes.statusCode, 200);
  assert.ok(allRes.json().businesses.length > home.featuredBusinesses.length);

  // Admin creates a new promotion and features biz-shop-2 on Home
  const createPromoRes = await app.inject({
    method: 'POST',
    url: '/api/v1/admin/promotions',
    headers: { authorization: `Bearer ${adminAuth.accessToken}` },
    payload: {
      kind: 'NEWS',
      title: 'TechZone Yangi Keldi',
      subtitle: 'Barcha gadjetlar katalog bo‘limida',
      badgeText: 'YANGILIK',
      businessId: 'biz-shop-2',
      accentTone: 'cobalt',
      sortOrder: 0,
      isActive: true,
    },
  });
  assert.equal(createPromoRes.statusCode, 201);
  const promoId = createPromoRes.json().promotion.id;

  const featureRes = await app.inject({
    method: 'PATCH',
    url: '/api/v1/admin/businesses/biz-shop-2',
    headers: { authorization: `Bearer ${adminAuth.accessToken}` },
    payload: { isFeatured: true },
  });
  assert.equal(featureRes.statusCode, 200);
  assert.equal(featureRes.json().business.isFeatured, true);

  const updatedHome = await app.inject({ method: 'GET', url: '/api/v1/discovery/home' });
  const updatedBody = updatedHome.json();
  assert.equal(updatedBody.featuredBusinesses.length, 3);
  assert.ok(updatedBody.promotions.some((p: { id: string }) => p.id === promoId));

  // Admin cleans up promotion and unfeatures biz-shop-2
  const delPromo = await app.inject({
    method: 'DELETE',
    url: `/api/v1/admin/promotions/${promoId}`,
    headers: { authorization: `Bearer ${adminAuth.accessToken}` },
  });
  assert.equal(delPromo.statusCode, 200);
});

function buildMultipartBody(
  fieldName: string,
  filename: string,
  contentType: string,
  content: Buffer
): { body: Buffer; contentTypeHeader: string } {
  const boundary = '----ZaraMarketTestBoundary7d9f2a';
  const header = Buffer.from(
    `--${boundary}\r\n` +
      `Content-Disposition: form-data; name="${fieldName}"; filename="${filename}"\r\n` +
      `Content-Type: ${contentType}\r\n\r\n`,
    'utf8'
  );
  const footer = Buffer.from(`\r\n--${boundary}--\r\n`, 'utf8');
  return {
    body: Buffer.concat([header, content, footer]),
    contentTypeHeader: `multipart/form-data; boundary=${boundary}`,
  };
}

test('Media Upload & Business/Menu Photo Management: magic-byte validation, RBAC, and public visibility', async () => {
  const uploadedPaths: string[] = [];
  const validPng = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    0x49, 0x48, 0x44, 0x52,
  ]);
  const validJpg = Buffer.from([
    0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
  ]);

  try {
    const seller1 = await loginAs('+998900000002', 'Seller123!');
    const seller2 = await loginAs('+998900000005', 'Seller123!');
    const cafeAuth = await loginAs('+998900000003', 'Cafe123!');
    const customer = await loginAs('+998900000004', 'User123!');
    const adminAuth = await loginAs('+998900000001', 'Admin123!');

    const pngPart = buildMultipartBody('file', 'shop.png', 'image/png', validPng);

    // 1. Unauthenticated upload rejected
    const unauthUpload = await app.inject({
      method: 'POST',
      url: '/api/v1/partner/upload',
      headers: { 'content-type': pngPart.contentTypeHeader },
      payload: pngPart.body,
    });
    assert.equal(unauthUpload.statusCode, 401);

    // 2. Customer role cannot upload partner images
    const userUpload = await app.inject({
      method: 'POST',
      url: '/api/v1/partner/upload',
      headers: {
        authorization: `Bearer ${customer.accessToken}`,
        'content-type': pngPart.contentTypeHeader,
      },
      payload: pngPart.body,
    });
    assert.equal(userUpload.statusCode, 403);

    // 3. Invalid non-image payload rejected even if declared image/png
    const fakePart = buildMultipartBody(
      'file',
      'fake.png',
      'image/png',
      Buffer.from('not-a-real-png-binary-payload-12345')
    );
    const badUpload = await app.inject({
      method: 'POST',
      url: '/api/v1/partner/upload',
      headers: {
        authorization: `Bearer ${seller1.accessToken}`,
        'content-type': fakePart.contentTypeHeader,
      },
      payload: fakePart.body,
    });
    assert.equal(badUpload.statusCode, 400);

    // 4. Seller 1 uploads valid PNG and gets served /uploads/:filename
    const shopUpload = await app.inject({
      method: 'POST',
      url: '/api/v1/partner/upload',
      headers: {
        authorization: `Bearer ${seller1.accessToken}`,
        'content-type': pngPart.contentTypeHeader,
      },
      payload: pngPart.body,
    });
    assert.equal(shopUpload.statusCode, 201);
    const { filename: shopFile, imageUrl: shopImageUrl } = shopUpload.json() as {
      filename: string;
      imageUrl: string;
    };
    assert.match(shopImageUrl, /^\/uploads\/[a-f0-9-]+\.png$/);
    uploadedPaths.push(path.join(env.uploadsDir, shopFile));

    const fetchImg = await app.inject({ method: 'GET', url: shopImageUrl });
    assert.equal(fetchImg.statusCode, 200);
    assert.equal(fetchImg.headers['content-type'], 'image/png');
    assert.deepEqual(fetchImg.rawPayload, validPng);

    // Invalid upload path returns 404
    const badFetch = await app.inject({
      method: 'GET',
      url: '/uploads/..%2Fsecret.png',
    });
    assert.equal(badFetch.statusCode, 404);

    // 5. Seller 2 cannot overwrite Seller 1's business photo
    const forbiddenBizPatch = await app.inject({
      method: 'PATCH',
      url: '/api/v1/partner/businesses/biz-shop-1',
      headers: { authorization: `Bearer ${seller2.accessToken}` },
      payload: { imageUrl: shopImageUrl },
    });
    assert.equal(forbiddenBizPatch.statusCode, 403);

    // Seller 1 updates own business photo
    const okBizPatch = await app.inject({
      method: 'PATCH',
      url: '/api/v1/partner/businesses/biz-shop-1',
      headers: { authorization: `Bearer ${seller1.accessToken}` },
      payload: { imageUrl: shopImageUrl },
    });
    assert.equal(okBizPatch.statusCode, 200);
    assert.equal(okBizPatch.json().business.imageUrl, shopImageUrl);

    const publicBiz = await app.inject({
      method: 'GET',
      url: '/api/v1/discovery/businesses/biz-shop-1',
    });
    assert.equal(publicBiz.statusCode, 200);
    assert.equal(publicBiz.json().business.imageUrl, shopImageUrl);

    // 6. Cafe uploads dish JPG & attaches it to a new menu item
    const jpgPart = buildMultipartBody('file', 'plov.jpg', 'image/jpeg', validJpg);
    const dishUpload = await app.inject({
      method: 'POST',
      url: '/api/v1/partner/upload',
      headers: {
        authorization: `Bearer ${cafeAuth.accessToken}`,
        'content-type': jpgPart.contentTypeHeader,
      },
      payload: jpgPart.body,
    });
    assert.equal(dishUpload.statusCode, 201);
    const { filename: dishFile, imageUrl: dishImageUrl } = dishUpload.json() as {
      filename: string;
      imageUrl: string;
    };
    assert.match(dishImageUrl, /^\/uploads\/[a-f0-9-]+\.jpg$/);
    uploadedPaths.push(path.join(env.uploadsDir, dishFile));

    const createDishRes = await app.inject({
      method: 'POST',
      url: '/api/v1/partner/businesses/biz-cafe-1/catalog',
      headers: { authorization: `Bearer ${cafeAuth.accessToken}` },
      payload: {
        categoryName: 'Issiq taomlar',
        name: 'Toshkent Oshi',
        description: 'Maxsus rasm bilan osh',
        price: 42000,
        unit: 'porsiya',
        prepMinutes: 20,
        isAvailable: true,
        imageUrl: dishImageUrl,
      },
    });
    assert.equal(createDishRes.statusCode, 201);
    const createdItem = createDishRes.json().item;
    assert.equal(createdItem.imageUrl, dishImageUrl);

    const publicCafe = await app.inject({
      method: 'GET',
      url: '/api/v1/discovery/businesses/biz-cafe-1',
    });
    assert.equal(publicCafe.statusCode, 200);
    const foundDish = publicCafe
      .json()
      .items.find((i: { id: string }) => i.id === createdItem.id);
    assert.ok(foundDish);
    assert.equal(foundDish.imageUrl, dishImageUrl);

    // 7. Admin upload endpoint also works (both multipart and base64 JSON)
    const adminUpload = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/upload',
      headers: {
        authorization: `Bearer ${adminAuth.accessToken}`,
        'content-type': pngPart.contentTypeHeader,
      },
      payload: pngPart.body,
    });
    assert.equal(adminUpload.statusCode, 201);
    uploadedPaths.push(path.join(env.uploadsDir, adminUpload.json().filename));

    // 8. Base64 JSON upload works cleanly for mobile RN clients + data-URI prefix
    const b64Upload = await app.inject({
      method: 'POST',
      url: '/api/v1/partner/upload',
      headers: { authorization: `Bearer ${seller1.accessToken}` },
      payload: {
        imageBase64: `data:image/png;base64,${validPng.toString('base64')}`,
      },
    });
    assert.equal(b64Upload.statusCode, 201);
    const { filename: b64File, imageUrl: b64ImageUrl } = b64Upload.json() as {
      filename: string;
      imageUrl: string;
    };
    assert.match(b64ImageUrl, /^\/uploads\/[a-f0-9-]+\.png$/);
    uploadedPaths.push(path.join(env.uploadsDir, b64File));

    const badB64 = await app.inject({
      method: 'POST',
      url: '/api/v1/partner/upload',
      headers: { authorization: `Bearer ${seller1.accessToken}` },
      payload: {
        imageBase64: Buffer.from('not-an-image-bytes-here').toString('base64'),
      },
    });
    assert.equal(badB64.statusCode, 400);

    // 9. Public home, list, and partner dashboard all reflect saved imageUrl
    const homeRes = await app.inject({ method: 'GET', url: '/api/v1/discovery/home' });
    assert.equal(homeRes.statusCode, 200);
    const homeShop = homeRes
      .json()
      .featuredBusinesses.find((b: { id: string }) => b.id === 'biz-shop-1');
    assert.equal(homeShop?.imageUrl, shopImageUrl);

    const listRes = await app.inject({
      method: 'GET',
      url: '/api/v1/discovery/businesses?type=SHOP',
    });
    assert.equal(listRes.statusCode, 200);
    const listShop = listRes
      .json()
      .businesses.find((b: { id: string }) => b.id === 'biz-shop-1');
    assert.equal(listShop?.imageUrl, shopImageUrl);

    const partnerDash = await app.inject({
      method: 'GET',
      url: '/api/v1/partner/dashboard',
      headers: { authorization: `Bearer ${seller1.accessToken}` },
    });
    assert.equal(partnerDash.statusCode, 200);
    assert.equal(partnerDash.json().selectedBusiness?.imageUrl, shopImageUrl);
  } finally {
    for (const filePath of uploadedPaths) {
      fs.rmSync(filePath, { force: true });
    }
  }
});

test('Deleted promotions stay deleted across server restarts and disappear from public /home', async () => {
  const adminAuth = await loginAs('+998900000001', 'Admin123!');

  const listBefore = await app.inject({
    method: 'GET',
    url: '/api/v1/admin/promotions',
    headers: { authorization: `Bearer ${adminAuth.accessToken}` },
  });
  assert.equal(listBefore.statusCode, 200);
  const allPromos = listBefore.json().promotions as Array<{ id: string }>;
  assert.ok(allPromos.length > 0);

  for (const promo of allPromos) {
    const delRes = await app.inject({
      method: 'DELETE',
      url: `/api/v1/admin/promotions/${promo.id}`,
      headers: { authorization: `Bearer ${adminAuth.accessToken}` },
    });
    assert.equal(delRes.statusCode, 200);
  }

  // Simulate server restart running seedDatabaseIfEmpty again
  await seedDatabaseIfEmpty(getDb());

  const homeAfter = await app.inject({
    method: 'GET',
    url: '/api/v1/discovery/home',
  });
  assert.equal(homeAfter.statusCode, 200);
  assert.equal(homeAfter.json().promotions.length, 0);
});

test('Production Infra: PostgreSQL SQL placeholder translation & S3/R2 object storage adapter', async () => {
  const translated = translateSqlToPostgres(
    `SELECT * FROM businesses WHERE name = ? AND note = 'is it ok?' AND is_active = ?`
  );
  assert.equal(
    translated,
    `SELECT * FROM businesses WHERE name = $1 AND note = 'is it ok?' AND is_active = $2`
  );

  const healthRes = await app.inject({ method: 'GET', url: '/health' });
  assert.equal(healthRes.statusCode, 200);
  assert.equal(healthRes.json().ok, true);
  assert.equal(healthRes.json().db, 'sqlite');

  const validPng = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    0x49, 0x48, 0x44, 0x52,
  ]);
  let capturedKey = '';
  let capturedMime = '';

  setObjectStorageForTesting(async (key, _buf, contentType) => {
    capturedKey = key;
    capturedMime = contentType;
    return `https://cdn.zaramarket.uz/${key}`;
  });

  try {
    const seller1 = await loginAs('+998900000002', 'Seller123!');
    const uploadRes = await app.inject({
      method: 'POST',
      url: '/api/v1/partner/upload',
      headers: { authorization: `Bearer ${seller1.accessToken}` },
      payload: { imageBase64: validPng.toString('base64') },
    });
    assert.equal(uploadRes.statusCode, 201);
    const { imageUrl } = uploadRes.json() as { imageUrl: string };
    assert.match(capturedKey, /^uploads\/[a-f0-9-]+\.png$/);
    assert.equal(capturedMime, 'image/png');
    assert.equal(imageUrl, `https://cdn.zaramarket.uz/${capturedKey}`);

    const patchRes = await app.inject({
      method: 'PATCH',
      url: '/api/v1/partner/businesses/biz-shop-1',
      headers: { authorization: `Bearer ${seller1.accessToken}` },
      payload: { imageUrl },
    });
    assert.equal(patchRes.statusCode, 200);
    assert.equal(patchRes.json().business.imageUrl, imageUrl);
  } finally {
    setObjectStorageForTesting(null);
  }
});

test('Phase 1 Growth & Ops: Promo Codes, Order Reviews, and Telegram Bot Alerts + Webhook', async () => {
  const adminAuth = await loginAs('+998900000001', 'Admin123!');
  const cafeAuth = await loginAs('+998900000003', 'Cafe123!');
  const customer = await loginAs('+998900000004', 'User123!');

  // 1. Admin creates a 10% promo code ZARA10 with usageLimit=1 & minOrderAmount=40000
  const promoCreate = await app.inject({
    method: 'POST',
    url: '/api/v1/admin/promo-codes',
    headers: { authorization: `Bearer ${adminAuth.accessToken}` },
    payload: {
      code: 'zara10',
      title: '10% chegirma',
      discountType: 'PERCENT',
      discountValue: 10,
      minOrderAmount: 40000,
      usageLimit: 1,
      isActive: true,
    },
  });
  assert.equal(promoCreate.statusCode, 201);
  const promoId = promoCreate.json().promoCode.id as string;
  assert.equal(promoCreate.json().promoCode.code, 'ZARA10');

  // Public validation rejects below minOrderAmount and succeeds above it
  const lowValidate = await app.inject({
    method: 'POST',
    url: '/api/v1/discovery/promo-codes/validate',
    payload: { code: 'ZARA10', subtotal: 20000 },
  });
  assert.equal(lowValidate.statusCode, 400);

  const okValidate = await app.inject({
    method: 'POST',
    url: '/api/v1/discovery/promo-codes/validate',
    payload: { code: 'zara10', subtotal: 48000 },
  });
  assert.equal(okValidate.statusCode, 200);
  assert.equal(okValidate.json().discountAmount, 4800);
  assert.equal(okValidate.json().finalSubtotal, 43200);

  // 2. Cafe links Telegram Chat ID and captures incoming order notification
  const linkTg = await app.inject({
    method: 'PATCH',
    url: '/api/v1/partner/businesses/biz-cafe-1',
    headers: { authorization: `Bearer ${cafeAuth.accessToken}` },
    payload: { telegramChatId: '777888999' },
  });
  assert.equal(linkTg.statusCode, 200);
  assert.equal(linkTg.json().business.telegramChatId, '777888999');

  const tgMessages: Array<{ chatId: string; text: string; callbacks: string[] }> = [];
  setTelegramSenderForTesting(async (msg) => {
    tgMessages.push({
      chatId: msg.chatId,
      text: msg.text,
      callbacks: (msg.inlineKeyboard ?? []).flat().map((b) => b.callback_data),
    });
  });

  try {
    // 3. Customer places order at Cafe 1 with promoCode ZARA10 (1x Osh = 48000 -> 10% = 4800 off -> 43200 + 10000 delivery = 53200)
    const orderRes = await app.inject({
      method: 'POST',
      url: '/api/v1/orders',
      headers: { authorization: `Bearer ${customer.accessToken}` },
      payload: {
        businessId: 'biz-cafe-1',
        items: [{ catalogItemId: 'itm-c1-1', quantity: 1 }],
        deliveryAddress: 'Toshkent sh., Amir Temur 10',
        paymentMethod: 'CASH',
        promoCode: 'ZARA10',
      },
    });
    assert.equal(orderRes.statusCode, 201);
    const createdOrder = orderRes.json().order;
    assert.equal(createdOrder.promoCode, 'ZARA10');
    assert.equal(createdOrder.discountAmount, 4800);
    assert.equal(createdOrder.totalAmount, 53200);
    assert.equal(createdOrder.commissionAmount, 4320); // 10% of net 43200
    assert.ok(createdOrder.businessPhone.length > 0);
    assert.equal(createdOrder.review, null);

    // Wait microtask for fire-and-forget notification
    await new Promise((r) => setTimeout(r, 20));
    assert.ok(tgMessages.some((m) => m.chatId === '777888999' && m.text.includes(createdOrder.orderNumber)));

    // Second use of ZARA10 fails because usageLimit = 1
    const secondValidate = await app.inject({
      method: 'POST',
      url: '/api/v1/discovery/promo-codes/validate',
      payload: { code: 'ZARA10', subtotal: 48000 },
    });
    assert.equal(secondValidate.statusCode, 400);

    // 4. Non-completed order review rejected
    const earlyReview = await app.inject({
      method: 'POST',
      url: `/api/v1/orders/${createdOrder.id}/review`,
      headers: { authorization: `Bearer ${customer.accessToken}` },
      payload: { rating: 5, comment: 'Zo‘r!' },
    });
    assert.equal(earlyReview.statusCode, 400);

    // 5. Telegram webhook with wrong secret fails 403, wrong chatId fails 403, valid Cafe chat transitions order to ACCEPTED!
    const badSecretHook = await app.inject({
      method: 'POST',
      url: '/api/v1/webhooks/telegram/wrong-secret',
      payload: {},
    });
    assert.equal(badSecretHook.statusCode, 403);

    const badChatHook = await app.inject({
      method: 'POST',
      url: '/api/v1/webhooks/telegram/test-tg-webhook-secret',
      payload: {
        callback_query: {
          id: 'cb-1',
          data: `ord:${createdOrder.id}:ACCEPTED`,
          message: { chat: { id: 123456 } },
        },
      },
    });
    assert.equal(badChatHook.statusCode, 403);

    const okAcceptHook = await app.inject({
      method: 'POST',
      url: '/api/v1/webhooks/telegram/test-tg-webhook-secret',
      payload: {
        callback_query: {
          id: 'cb-2',
          data: `ord:${createdOrder.id}:ACCEPTED`,
          message: { chat: { id: 777888999 } },
        },
      },
    });
    assert.equal(okAcceptHook.statusCode, 200);

    // Complete the order via Cafe API
    for (const nextSt of ['DELIVERING', 'COMPLETED']) {
      const trRes = await app.inject({
        method: 'PATCH',
        url: `/api/v1/partner/orders/${createdOrder.id}/status`,
        headers: { authorization: `Bearer ${cafeAuth.accessToken}` },
        payload: { status: nextSt },
      });
      assert.equal(trRes.statusCode, 200);
    }

    // 6. Customer submits 4-star review; duplicate rejected 409; public detail returns reviews
    const reviewRes = await app.inject({
      method: 'POST',
      url: `/api/v1/orders/${createdOrder.id}/review`,
      headers: { authorization: `Bearer ${customer.accessToken}` },
      payload: { rating: 4, comment: 'Issiq va mazali keldi' },
    });
    assert.equal(reviewRes.statusCode, 201);
    assert.equal(reviewRes.json().order.review.rating, 4);

    const dupReview = await app.inject({
      method: 'POST',
      url: `/api/v1/orders/${createdOrder.id}/review`,
      headers: { authorization: `Bearer ${customer.accessToken}` },
      payload: { rating: 5, comment: 'Yana' },
    });
    assert.equal(dupReview.statusCode, 409);

    const publicCafe = await app.inject({
      method: 'GET',
      url: '/api/v1/discovery/businesses/biz-cafe-1',
    });
    assert.equal(publicCafe.statusCode, 200);
    assert.equal(publicCafe.json().business.rating, 4);
    assert.equal(publicCafe.json().reviews.length, 1);
    assert.equal(publicCafe.json().reviews[0].comment, 'Issiq va mazali keldi');

    // Admin cleans up promo code
    const delPromoCode = await app.inject({
      method: 'DELETE',
      url: `/api/v1/admin/promo-codes/${promoId}`,
      headers: { authorization: `Bearer ${adminAuth.accessToken}` },
    });
    assert.equal(delPromoCode.statusCode, 200);
  } finally {
    setTelegramSenderForTesting(null);
  }
});

test('Phase 2A: Saved Addresses, Push Notifications & Support Tickets', async () => {
  const sentPushes: Array<{ to: string; title: string; body: string; data?: Record<string, string> }> = [];
  const sentTg: Array<{ chatId: string; text: string }> = [];
  setPushSenderForTesting(async (msgs) => {
    sentPushes.push(...msgs);
  });
  setTelegramSenderForTesting(async (msg) => {
    sentTg.push({ chatId: msg.chatId, text: msg.text });
  });

  try {
    const adminAuth = await loginAs('+998900000001', 'Admin123!');
    const sellerAuth = await loginAs('+998900000002', 'Seller123!');
    const customer = await loginAs('+998900000004', 'User123!');

    // 1. Saved Addresses CRUD + auto-default switching + isolation
    const addr1Res = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/me/addresses',
      headers: { authorization: `Bearer ${customer.accessToken}` },
      payload: {
        label: 'Uy',
        addressLine: 'Zarafshon, 3-mikrorayon 12-uy',
        latitude: 41.5762,
        longitude: 64.2051,
      },
    });
    assert.equal(addr1Res.statusCode, 201);
    const addr1 = addr1Res.json().address;
    assert.equal(addr1.isDefault, true);

    const addr2Res = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/me/addresses',
      headers: { authorization: `Bearer ${customer.accessToken}` },
      payload: {
        label: 'Ish',
        addressLine: 'Markaziy ko‘cha 5',
        isDefault: true,
      },
    });
    assert.equal(addr2Res.statusCode, 201);
    const addr2 = addr2Res.json().address;
    assert.equal(addr2.isDefault, true);

    // Cross-user isolation
    const otherDel = await app.inject({
      method: 'DELETE',
      url: `/api/v1/auth/me/addresses/${addr1.id}`,
      headers: { authorization: `Bearer ${sellerAuth.accessToken}` },
    });
    assert.equal(otherDel.statusCode, 404);

    // Deleting default promotes remaining address
    const delDefault = await app.inject({
      method: 'DELETE',
      url: `/api/v1/auth/me/addresses/${addr2.id}`,
      headers: { authorization: `Bearer ${customer.accessToken}` },
    });
    assert.equal(delDefault.statusCode, 200);

    const listAddrRes = await app.inject({
      method: 'GET',
      url: '/api/v1/auth/me/addresses',
      headers: { authorization: `Bearer ${customer.accessToken}` },
    });
    assert.equal(listAddrRes.statusCode, 200);
    assert.equal(listAddrRes.json().addresses.length, 1);
    assert.equal(listAddrRes.json().addresses[0].isDefault, true);

    // 2. Push tokens registration + New Order push to Partner + Status Push to Customer
    const regCustPush = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/me/push-token',
      headers: { authorization: `Bearer ${customer.accessToken}` },
      payload: {
        token: 'ExponentPushToken[customer-token-1]',
        platform: 'android',
        deviceName: 'Pixel',
      },
    });
    assert.equal(regCustPush.statusCode, 200);

    const regSellerPush = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/me/push-token',
      headers: { authorization: `Bearer ${sellerAuth.accessToken}` },
      payload: {
        token: 'ExponentPushToken[seller-token-1]',
        platform: 'ios',
        deviceName: 'iPhone',
      },
    });
    assert.equal(regSellerPush.statusCode, 200);

    const shopCatalog = await app.inject({
      method: 'GET',
      url: '/api/v1/discovery/businesses/biz-shop-1',
    });
    const firstShopItem = shopCatalog.json().items[0];
    assert.ok(firstShopItem);

    const newOrderRes = await app.inject({
      method: 'POST',
      url: '/api/v1/orders',
      headers: { authorization: `Bearer ${customer.accessToken}` },
      payload: {
        businessId: 'biz-shop-1',
        items: [{ catalogItemId: firstShopItem.id, quantity: 1 }],
        deliveryAddress: addr1.addressLine,
        paymentMethod: 'CASH',
      },
    });
    assert.equal(newOrderRes.statusCode, 201);
    const orderId = newOrderRes.json().order.id;

    // Give fire-and-forget async push query a tick
    await new Promise((r) => setTimeout(r, 40));
    assert.ok(
      sentPushes.some(
        (p) =>
          p.to === 'ExponentPushToken[seller-token-1]' &&
          p.data?.orderId === orderId &&
          p.data?.type === 'NEW_ORDER'
      ),
      'Seller should receive NEW_ORDER push notification'
    );

    const acceptRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/partner/orders/${orderId}/status`,
      headers: { authorization: `Bearer ${sellerAuth.accessToken}` },
      payload: { status: 'ACCEPTED' },
    });
    assert.equal(acceptRes.statusCode, 200);

    await new Promise((r) => setTimeout(r, 40));
    assert.ok(
      sentPushes.some(
        (p) =>
          p.to === 'ExponentPushToken[customer-token-1]' &&
          p.data?.orderId === orderId &&
          p.data?.status === 'ACCEPTED'
      ),
      'Customer should receive ACCEPTED push notification'
    );

    // 3. Support Info, Support Ticket submission, Admin reply + Push
    const supportInfoRes = await app.inject({
      method: 'GET',
      url: '/api/v1/discovery/support-info',
    });
    assert.equal(supportInfoRes.statusCode, 200);
    assert.ok(supportInfoRes.json().phone);
    assert.ok(supportInfoRes.json().telegramUrl.startsWith('https://t.me/'));

    const guestBadTicket = await app.inject({
      method: 'POST',
      url: '/api/v1/discovery/support/tickets',
      payload: { subject: 'Savol', message: 'Telefonimni bermadim' },
    });
    assert.equal(guestBadTicket.statusCode, 400);

    const custTicketRes = await app.inject({
      method: 'POST',
      url: '/api/v1/discovery/support/tickets',
      headers: { authorization: `Bearer ${customer.accessToken}` },
      payload: {
        orderId,
        subject: 'Buyurtma vaqti haqida',
        message: 'Kuryer qachon yetib keladi?',
      },
    });
    assert.equal(custTicketRes.statusCode, 201);
    const ticketId = custTicketRes.json().ticket.id;

    // Customer cannot access Admin support list
    const forbiddenSupport = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/support-tickets',
      headers: { authorization: `Bearer ${customer.accessToken}` },
    });
    assert.equal(forbiddenSupport.statusCode, 403);

    const adminReplyRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/support-tickets/${ticketId}`,
      headers: { authorization: `Bearer ${adminAuth.accessToken}` },
      payload: {
        status: 'REPLIED',
        adminReply: 'Kuryer 10 daqiqada yetib boradi.',
      },
    });
    assert.equal(adminReplyRes.statusCode, 200);
    assert.equal(adminReplyRes.json().ticket.status, 'REPLIED');

    await new Promise((r) => setTimeout(r, 40));
    assert.ok(
      sentPushes.some(
        (p) =>
          p.to === 'ExponentPushToken[customer-token-1]' &&
          p.data?.type === 'SUPPORT_REPLY' &&
          p.data?.ticketId === ticketId
      ),
      'Customer should receive push notification on Support reply'
    );

    const myTicketsRes = await app.inject({
      method: 'GET',
      url: '/api/v1/auth/me/support-tickets',
      headers: { authorization: `Bearer ${customer.accessToken}` },
    });
    assert.equal(myTicketsRes.statusCode, 200);
    assert.ok(
      myTicketsRes.json().tickets.some((t: { id: string; adminReply: string }) => t.id === ticketId && t.adminReply.includes('10 daqiqada'))
    );

    const unregPush = await app.inject({
      method: 'DELETE',
      url: '/api/v1/auth/me/push-token',
      headers: { authorization: `Bearer ${customer.accessToken}` },
      payload: { token: 'ExponentPushToken[customer-token-1]' },
    });
    assert.equal(unregPush.statusCode, 200);
  } finally {
    setPushSenderForTesting(null);
    setTelegramSenderForTesting(null);
  }
});

test('Account deletion: hard-deletes clean users, anonymizes order history, and frees phone', async () => {
  // 1. Fresh user with saved address -> hard delete
  const cleanPhone = '+998907771122';
  const regClean = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/register',
    payload: {
      fullName: 'Test Delete Clean',
      phone: cleanPhone,
      password: 'Delete123!',
    },
  });
  assert.equal(regClean.statusCode, 201);
  const cleanAuth = regClean.json();

  await app.inject({
    method: 'POST',
    url: '/api/v1/auth/me/addresses',
    headers: { authorization: `Bearer ${cleanAuth.accessToken}` },
    payload: { label: 'Uy', addressLine: 'Test street 1' },
  });

  // Wrong password fails 401
  const wrongPassDel = await app.inject({
    method: 'DELETE',
    url: '/api/v1/auth/me',
    headers: { authorization: `Bearer ${cleanAuth.accessToken}` },
    payload: { password: 'WrongPassword!' },
  });
  assert.equal(wrongPassDel.statusCode, 401);

  const okCleanDel = await app.inject({
    method: 'DELETE',
    url: '/api/v1/auth/me',
    headers: { authorization: `Bearer ${cleanAuth.accessToken}` },
    payload: { password: 'Delete123!' },
  });
  assert.equal(okCleanDel.statusCode, 200);
  assert.equal(okCleanDel.json().mode, 'deleted');

  // Re-registering with the freed phone succeeds
  const reRegClean = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/register',
    payload: {
      fullName: 'Returned User',
      phone: cleanPhone,
      password: 'NewPass123!',
    },
  });
  assert.equal(reRegClean.statusCode, 201);

  // 2. User with an active PENDING order is blocked (409), and once cancelled can delete (anonymized)
  const ordPhone = '+998907773344';
  const regOrdUser = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/register',
    payload: {
      fullName: 'Order User',
      phone: ordPhone,
      password: 'Delete123!',
    },
  });
  assert.equal(regOrdUser.statusCode, 201);
  const ordAuth = regOrdUser.json();

  const shopDetail = await app.inject({
    method: 'GET',
    url: '/api/v1/discovery/businesses/biz-shop-1',
  });
  const detailJson = shopDetail.json();
  const firstItem = (detailJson.items ?? detailJson.catalog ?? [])[0];
  assert.ok(firstItem, 'Shop should have at least one catalog item');

  const ordRes = await app.inject({
    method: 'POST',
    url: '/api/v1/orders',
    headers: { authorization: `Bearer ${ordAuth.accessToken}` },
    payload: {
      businessId: 'biz-shop-1',
      items: [{ catalogItemId: firstItem.id, quantity: 1 }],
      deliveryAddress: 'Zarafshon 5-uy',
      customerPhone: ordPhone,
      paymentMethod: 'CASH',
    },
  });
  assert.equal(ordRes.statusCode, 201);
  const orderId = ordRes.json().order.id;

  const blockedDel = await app.inject({
    method: 'DELETE',
    url: '/api/v1/auth/me',
    headers: { authorization: `Bearer ${ordAuth.accessToken}` },
    payload: { password: 'Delete123!' },
  });
  assert.equal(blockedDel.statusCode, 409);

  await app.inject({
    method: 'POST',
    url: `/api/v1/orders/${orderId}/cancel`,
    headers: { authorization: `Bearer ${ordAuth.accessToken}` },
    payload: { reason: 'Sinov' },
  });

  const anonDel = await app.inject({
    method: 'DELETE',
    url: '/api/v1/auth/me',
    headers: { authorization: `Bearer ${ordAuth.accessToken}` },
    payload: { password: 'Delete123!' },
  });
  assert.equal(anonDel.statusCode, 200);
  assert.equal(anonDel.json().mode, 'anonymized');

  // Old refresh token is revoked and login fails, while same phone can register again cleanly
  const oldRefresh = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/refresh',
    payload: { refreshToken: ordAuth.refreshToken },
  });
  assert.equal(oldRefresh.statusCode, 401);

  const reRegOrd = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/register',
    payload: {
      fullName: 'Fresh Again',
      phone: ordPhone,
      password: 'NewPass123!',
    },
  });
  assert.equal(reRegOrd.statusCode, 201);
});
