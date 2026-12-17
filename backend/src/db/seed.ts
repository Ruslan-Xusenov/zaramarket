import { calculateCommissionAmount } from '../utils/money';
import { hashPassword } from '../utils/security';
import { DbClient } from './database';

async function hasSeedMarker(db: DbClient, key: string): Promise<boolean> {
  const row = await db.get<{ value: string }>(
    'SELECT value FROM seed_meta WHERE key = ?',
    key
  );
  return Boolean(row);
}

async function setSeedMarker(db: DbClient, key: string): Promise<void> {
  await db.run(
    `INSERT INTO seed_meta (key, value) VALUES (?, ?)
     ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
    key,
    new Date().toISOString()
  );
}

async function seedDefaultPromotions(db: DbClient, now: string): Promise<void> {
  const sql = `
    INSERT INTO promotions (
      id, kind, title, subtitle, badge_text, business_id, accent_tone, sort_order, is_active, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
    ON CONFLICT (id) DO NOTHING
  `;
  await db.run(
    sql,
    'promo-1',
    'PROMO',
    'Zara SuperMarket aksiyasi',
    '100 000 so‘mdan oshgan xaridlarga tezkor yetkazib berish',
    'AKSIYA',
    'biz-shop-1',
    'cobalt',
    1,
    now,
    now
  );
  await db.run(
    sql,
    'promo-2',
    'NEWS',
    'Xizmatlar bo‘limi yangilandi',
    'Endi sartaroshxona va go‘zallik salonlariga oldindan yozilish mumkin',
    'YANGILIK',
    'biz-svc-1',
    'emerald',
    2,
    now,
    now
  );
  await db.run(
    sql,
    'promo-3',
    'PROMO',
    'Rayhon Milliy & Burger tushlik to‘plami',
    'Issiq taom va ichimliklar bitta buyurtmada 15% gacha foyda bilan',
    '-15%',
    'biz-cafe-1',
    'amber',
    3,
    now,
    now
  );
}

export async function seedDatabaseIfEmpty(db: DbClient): Promise<void> {
  const existing = await db.get<{ count: number }>(
    'SELECT COUNT(*) as count FROM users'
  );
  if ((existing?.count ?? 0) > 0) {
    if (!(await hasSeedMarker(db, 'featured_backfill_v1'))) {
      const featuredCount = await db.get<{ count: number }>(
        'SELECT COUNT(*) as count FROM businesses WHERE is_featured = 1'
      );
      const touchedBusinesses = await db.get<{ count: number }>(
        `SELECT COUNT(*) as count FROM audit_logs
         WHERE action IN ('UPDATE_BUSINESS', 'CREATE_BUSINESS', 'DEACTIVATE_BUSINESS', 'DELETE_BUSINESS')`
      );

      if (
        (featuredCount?.count ?? 0) === 0 &&
        (touchedBusinesses?.count ?? 0) === 0
      ) {
        await db.run(
          `UPDATE businesses SET is_featured = 1 WHERE id IN ('biz-shop-1', 'biz-cafe-1')`
        );
      }
      await setSeedMarker(db, 'featured_backfill_v1');
    }

    if (!(await hasSeedMarker(db, 'promotions_backfill_v1'))) {
      const promoCount = await db.get<{ count: number }>(
        'SELECT COUNT(*) as count FROM promotions'
      );
      const touchedPromos = await db.get<{ count: number }>(
        `SELECT COUNT(*) as count FROM audit_logs
         WHERE action IN ('CREATE_PROMOTION', 'UPDATE_PROMOTION', 'DELETE_PROMOTION')`
      );

      if (
        (promoCount?.count ?? 0) === 0 &&
        (touchedPromos?.count ?? 0) === 0
      ) {
        await seedDefaultPromotions(db, new Date().toISOString());
      }
      await setSeedMarker(db, 'promotions_backfill_v1');
    }

    if (!(await hasSeedMarker(db, 'promotions_resurrection_cleanup_v1'))) {
      await db.run(`
        DELETE FROM promotions
        WHERE id IN ('promo-1', 'promo-2', 'promo-3')
          AND EXISTS (
            SELECT 1 FROM audit_logs a
            WHERE a.action = 'DELETE_PROMOTION'
              AND a.entity_id = promotions.id
              AND a.created_at < promotions.created_at
          )
      `);
      await setSeedMarker(db, 'promotions_resurrection_cleanup_v1');
    }
    return;
  }

  const now = new Date().toISOString();
  const [adminHash, sellerHash, cafeHash, userHash] = await Promise.all([
    hashPassword('Admin123!'),
    hashPassword('Seller123!'),
    hashPassword('Cafe123!'),
    hashPassword('User123!'),
  ]);

  const adminId = 'usr-admin-1';
  const sellerId = 'usr-seller-1';
  const seller2Id = 'usr-seller-2';
  const cafeOwnerId = 'usr-cafe-1';
  const userId = 'usr-customer-1';

  const insertUserSql = `
    INSERT INTO users (id, full_name, phone, email, password_hash, role, is_active, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)
  `;
  await db.run(insertUserSql, adminId, 'ZaraMarket Super Admin', '+998900000001', 'admin@zaramarket.uz', adminHash, 'ADMIN', now, now);
  await db.run(insertUserSql, sellerId, 'Akmal Sotuvchi (Zara Market)', '+998900000002', 'seller@zaramarket.uz', sellerHash, 'SELLER', now, now);
  await db.run(insertUserSql, seller2Id, 'Dilshod Tech Seller', '+998900000005', 'techseller@zaramarket.uz', sellerHash, 'SELLER', now, now);
  await db.run(insertUserSql, cafeOwnerId, 'Bobur Kafe Boshqaruvchi', '+998900000003', 'cafe@zaramarket.uz', cafeHash, 'CAFE', now, now);
  await db.run(insertUserSql, userId, 'Aziza Foydalanuvchi', '+998900000004', 'user@zaramarket.uz', userHash, 'USER', now, now);

  const insertCatSql = `
    INSERT INTO service_categories (id, slug, name, description, icon, sort_order, is_active, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)
  `;
  const catBarber = 'scat-barbershop';
  const catBeauty = 'scat-beauty';
  const catCleaning = 'scat-cleaning';
  const catAuto = 'scat-auto';

  await db.run(insertCatSql, catBarber, 'sartaroshxona', 'Sartaroshxona', 'Erkaklar va bolalar soch-soqol turmaklari', 'cut-outline', 1, now, now);
  await db.run(insertCatSql, catBeauty, 'gozallik-saloni', "Go'zallik saloni", 'Ayollar uchun makiyaj, manikyur va ukladka', 'sparkles-outline', 2, now, now);
  await db.run(insertCatSql, catCleaning, 'uy-tozalash', 'Tozalash xizmati', 'Uy va ofislarni professional tozalash', 'home-outline', 3, now, now);
  await db.run(insertCatSql, catAuto, 'avto-xizmat', 'Avto xizmatlar', 'Moyka, diagnostika va shinomontaj', 'car-sport-outline', 4, now, now);

  const insertBizSql = `
    INSERT INTO businesses (
      id, owner_id, type, service_category_id, name, description, address, phone,
      commission_bps, delivery_fee, estimated_minutes, rating, image_emoji, accent_color,
      is_open, is_featured, is_active, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, 1, ?, ?)
  `;

  const shopId = 'biz-shop-1';
  const shop2Id = 'biz-shop-2';
  const cafeId = 'biz-cafe-1';
  const cafe2Id = 'biz-cafe-2';
  const svcBarberId = 'biz-svc-1';
  const svcBeautyId = 'biz-svc-2';

  await db.run(
    insertBizSql,
    shopId, sellerId, 'SHOP', null,
    'Zara SuperMarket',
    'Kundalik oziq-ovqat, ichimliklar va ro‘zg‘or mahsulotlari tezkor yetkazib berish bilan',
    'Toshkent sh., Amir Temur ko‘chasi 14', '+998900000002',
    100, 8000, 25, 4.9, 'M', '#EFF6FF', 1, now, now
  );
  await db.run(
    insertBizSql,
    shop2Id, seller2Id, 'SHOP', null,
    'TechZone Elektronika',
    'Smartfon aksessuarlari, quloqchinlar va gadjetlar',
    'Toshkent sh., Malika bozori B-12', '+998900000005',
    200, 12000, 40, 4.8, 'T', '#EFF6FF', 0, now, now
  );
  await db.run(
    insertBizSql,
    cafeId, cafeOwnerId, 'CAFE', null,
    'Rayhon Milliy & Burger',
    'Issiq milliy taomlar, burgerlar va yangi pishiriqlar',
    'Toshkent sh., Chilonzor 9-kvartal', '+998900000003',
    1000, 10000, 35, 4.9, 'R', '#FFFBEB', 1, now, now
  );
  await db.run(
    insertBizSql,
    cafe2Id, cafeOwnerId, 'CAFE', null,
    'CoffeeLab Roastery',
    'Specialty qahva, kruassan va shirinliklar',
    'Toshkent sh., Taras Shevchenko 21', '+998900000003',
    800, 7000, 20, 4.7, 'C', '#FFFBEB', 0, now, now
  );
  await db.run(
    insertBizSql,
    svcBarberId, adminId, 'SERVICE', catBarber,
    'Classic Barbershop',
    'Tajribali ustalar: soch turmagi, soqol tekislash va yuz parvarishi',
    'Toshkent sh., Oybek metro 5', '+998901112233',
    500, 0, 45, 4.9, 'B', '#ECFDF5', 0, now, now
  );
  await db.run(
    insertBizSql,
    svcBeautyId, adminId, 'SERVICE', catBeauty,
    'Malika Beauty Studio',
    'Go‘zallik saloni: manikyur, soch ukladka, makiyaj va parvarish',
    'Toshkent sh., Yunusobod 4-mavze', '+998904445566',
    700, 0, 60, 4.9, 'M', '#ECFDF5', 0, now, now
  );

  await seedDefaultPromotions(db, now);
  await setSeedMarker(db, 'initial_seed_v1');
  await setSeedMarker(db, 'featured_backfill_v1');
  await setSeedMarker(db, 'promotions_backfill_v1');
  await setSeedMarker(db, 'promotions_resurrection_cleanup_v1');

  const insertItemSql = `
    INSERT INTO catalog_items (
      id, business_id, category_name, name, description, price, unit, stock_qty, prep_minutes, is_available, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
  `;

  await db.run(insertItemSql, 'itm-s1-1', shopId, 'Oziq-ovqat', 'Kungaboqar yog‘i 1L', 'Tozalangan oliy navli o‘simlik yog‘i', 24000, 'dona', 85, 5, now, now);
  await db.run(insertItemSql, 'itm-s1-2', shopId, 'Oziq-ovqat', 'Lazer guruch 2 kg', 'Xorazm sara lazer guruchi', 52000, 'qadoq', 40, 5, now, now);
  await db.run(insertItemSql, 'itm-s1-3', shopId, 'Sut mahsulotlari', 'Yangi sut 1L (3.2%)', 'Tabiiy ferma suti', 14000, 'dona', 50, 5, now, now);
  await db.run(insertItemSql, 'itm-s1-4', shopId, 'Ichimliklar', 'Gazsiz suv 1.5L (6 dona)', 'Toza ichimlik suvi paketi', 21000, 'paket', 60, 5, now, now);
  await db.run(insertItemSql, 'itm-s2-1', shop2Id, 'Aksessuarlar', 'USB-C Tezkor Kabel 2m', '100W PD quvvatlash kabeli', 65000, 'dona', 30, 10, now, now);
  await db.run(insertItemSql, 'itm-s2-2', shop2Id, 'Audio', 'Simsiz Quloqchin Pro', 'Shovqinni pasaytiruvchi Bluetooth 5.3', 320000, 'dona', 15, 10, now, now);
  await db.run(insertItemSql, 'itm-c1-1', cafeId, 'Milliy taomlar', 'Toshkent Oshi (1 porsiya)', 'Qo‘y go‘shti, no‘xat va mayiz bilan', 48000, 'porsiya', null, 20, now, now);
  await db.run(insertItemSql, 'itm-c1-2', cafeId, 'Burgerlar', 'Zara Double Cheese Burger', 'Ikki qavat mol go‘shti, cheddar pishloq', 42000, 'dona', null, 15, now, now);
  await db.run(insertItemSql, 'itm-c1-3', cafeId, 'Ichimliklar', 'Limonli Muzdek Choy 0.5L', 'Tabiiy limon va yalpizli', 15000, 'stakan', null, 5, now, now);
  await db.run(insertItemSql, 'itm-c2-1', cafe2Id, 'Qahva', 'Karamelli Latte 350ml', 'Arabika espresso va yumshoq sut ko‘pigi', 28000, 'stakan', null, 7, now, now);
  await db.run(insertItemSql, 'itm-c2-2', cafe2Id, 'Shirinliklar', 'Shokoladli Kruassan', 'Yangi pishirilgan fransuz kruassani', 24000, 'dona', null, 5, now, now);
  await db.run(insertItemSql, 'itm-v1-1', svcBarberId, 'Soch', 'Erkaklar klassik soch turmagi', 'Yuvish, kesish va ukladka kiradi', 70000, 'xizmat', null, 40, now, now);
  await db.run(insertItemSql, 'itm-v1-2', svcBarberId, 'Soqol', 'Soqol modellashtirish', 'Issiq sochiq va xavfli ustara bilan', 45000, 'xizmat', null, 25, now, now);
  await db.run(insertItemSql, 'itm-v1-3', svcBarberId, 'Kompleks', 'Soch + Soqol VIP to‘plam', 'To‘liq parvarish va niqob', 105000, 'xizmat', null, 60, now, now);
  await db.run(insertItemSql, 'itm-v2-1', svcBeautyId, 'Manikyur', 'Gel-lak manikyur', 'Apparatli tozalash va qoplama', 140000, 'xizmat', null, 75, now, now);
  await db.run(insertItemSql, 'itm-v2-2', svcBeautyId, 'Makiyaj', 'Kechki makiyaj', 'Professional kosmetika bilan', 250000, 'xizmat', null, 60, now, now);

  const completedOrderTime = new Date(Date.now() - 3600 * 1000 * 3).toISOString();
  const completedShopSubtotal = 100000;
  const completedShopCommission = calculateCommissionAmount(completedShopSubtotal, 100);

  const insertOrderSql = `
    INSERT INTO orders (
      id, order_number, customer_id, business_id, business_type, status,
      subtotal, delivery_fee, total_amount, commission_bps_snapshot, commission_amount,
      delivery_address, customer_phone, scheduled_for, payment_method, note, cancel_reason,
      accepted_at, preparing_at, delivering_at, completed_at, cancelled_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?, ?, ?, NULL, ?, ?)
  `;
  const insertOrderItemSql = `
    INSERT INTO order_items (id, order_id, catalog_item_id, item_name, unit_price, quantity, line_total)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `;

  const ord1Id = 'ord-seed-1';
  await db.run(
    insertOrderSql,
    ord1Id, 'ZM-1001', userId, shopId, 'SHOP', 'COMPLETED',
    completedShopSubtotal, 8000, completedShopSubtotal + 8000, 100, completedShopCommission,
    'Toshkent sh., Yunusobod 11-kvartal, 24-uy', '+998900000004', null, 'CASH', 'Eshik oldida qo‘ng‘iroq qiling',
    completedOrderTime, completedOrderTime, completedOrderTime, completedOrderTime, completedOrderTime, completedOrderTime
  );
  await db.run(insertOrderItemSql, 'oi-1', ord1Id, 'itm-s1-2', 'Lazer guruch 2 kg', 52000, 1, 52000);
  await db.run(insertOrderItemSql, 'oi-2', ord1Id, 'itm-s1-1', 'Kungaboqar yog‘i 1L', 24000, 2, 48000);

  await db.run(
    `INSERT INTO system_debt_ledger (
      id, business_id, order_id, entry_type, amount, commission_bps, order_subtotal, description, created_by, created_at
    ) VALUES (?, ?, ?, 'COMMISSION_CHARGE', ?, 100, ?, ?, ?, ?)`,
    'led-seed-1',
    shopId,
    ord1Id,
    completedShopCommission,
    completedShopSubtotal,
    'Buyurtma #ZM-1001 (1% tizim ulushi)',
    sellerId,
    completedOrderTime
  );

  const activeTime = new Date(Date.now() - 600 * 1000).toISOString();
  const ord2Id = 'ord-seed-2';
  const cafeSubtotal = 90000;
  const cafeCommission = calculateCommissionAmount(cafeSubtotal, 1000);
  await db.run(
    insertOrderSql,
    ord2Id, 'ZM-1002', userId, cafeId, 'CAFE', 'PREPARING',
    cafeSubtotal, 10000, cafeSubtotal + 10000, 1000, cafeCommission,
    'Toshkent sh., Chilonzor 5-kvartal, 12-xonadon', '+998900000004', null, 'CASH', 'Sous alohida bo‘lsin',
    activeTime, activeTime, null, null, activeTime, activeTime
  );
  await db.run(insertOrderItemSql, 'oi-3', ord2Id, 'itm-c1-1', 'Toshkent Oshi (1 porsiya)', 48000, 1, 48000);
  await db.run(insertOrderItemSql, 'oi-4', ord2Id, 'itm-c1-2', 'Zara Double Cheese Burger', 42000, 1, 42000);

  const ord3Id = 'ord-seed-3';
  const svcSubtotal = 105000;
  const svcCommission = calculateCommissionAmount(svcSubtotal, 500);
  await db.run(
    insertOrderSql,
    ord3Id, 'ZM-1003', userId, svcBarberId, 'SERVICE', 'PENDING',
    svcSubtotal, 0, svcSubtotal, 500, svcCommission,
    'Classic Barbershop filiali (Oybek)', '+998900000004', 'Ertaga 15:00', 'CASH', 'Usta Jasurga yozib qo‘ying',
    null, null, null, null, now, now
  );
  await db.run(insertOrderItemSql, 'oi-5', ord3Id, 'itm-v1-3', 'Soch + Soqol VIP to‘plam', 105000, 1, 105000);
}
