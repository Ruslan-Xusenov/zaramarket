import { DbClient } from './database';

export async function runMigrations(db: DbClient): Promise<void> {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      phone TEXT NOT NULL UNIQUE,
      email TEXT UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('USER', 'SELLER', 'CAFE', 'ADMIN')),
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS refresh_tokens (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      revoked_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS service_categories (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      icon TEXT NOT NULL DEFAULT 'sparkles-outline',
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS businesses (
      id TEXT PRIMARY KEY,
      owner_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      type TEXT NOT NULL CHECK (type IN ('SHOP', 'CAFE', 'SERVICE')),
      service_category_id TEXT REFERENCES service_categories(id) ON DELETE SET NULL,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      commission_bps INTEGER NOT NULL DEFAULT 0 CHECK (commission_bps >= 0 AND commission_bps <= 10000),
      delivery_fee INTEGER NOT NULL DEFAULT 0 CHECK (delivery_fee >= 0),
      estimated_minutes INTEGER NOT NULL DEFAULT 30 CHECK (estimated_minutes >= 1),
      rating REAL NOT NULL DEFAULT 4.8,
      image_emoji TEXT NOT NULL DEFAULT '🏪',
      image_url TEXT,
      telegram_chat_id TEXT,
      accent_color TEXT NOT NULL DEFAULT '#FCE000',
      is_open INTEGER NOT NULL DEFAULT 1,
      is_featured INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS promotions (
      id TEXT PRIMARY KEY,
      kind TEXT NOT NULL CHECK (kind IN ('PROMO', 'NEWS')),
      title TEXT NOT NULL,
      subtitle TEXT NOT NULL DEFAULT '',
      badge_text TEXT NOT NULL DEFAULT '',
      business_id TEXT REFERENCES businesses(id) ON DELETE SET NULL,
      accent_tone TEXT NOT NULL DEFAULT 'cobalt' CHECK (accent_tone IN ('cobalt', 'emerald', 'amber', 'slate')),
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS catalog_items (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      category_name TEXT NOT NULL DEFAULT 'Asosiy',
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      price INTEGER NOT NULL CHECK (price >= 0),
      unit TEXT NOT NULL DEFAULT 'dona',
      stock_qty INTEGER,
      prep_minutes INTEGER NOT NULL DEFAULT 15,
      image_url TEXT,
      is_available INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      order_number TEXT NOT NULL UNIQUE,
      customer_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
      business_type TEXT NOT NULL CHECK (business_type IN ('SHOP', 'CAFE', 'SERVICE')),
      status TEXT NOT NULL CHECK (status IN ('PENDING', 'ACCEPTED', 'PREPARING', 'DELIVERING', 'COMPLETED', 'CANCELLED')),
      subtotal INTEGER NOT NULL CHECK (subtotal >= 0),
      delivery_fee INTEGER NOT NULL DEFAULT 0 CHECK (delivery_fee >= 0),
      promo_code TEXT,
      discount_amount INTEGER NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
      total_amount INTEGER NOT NULL CHECK (total_amount >= 0),
      commission_bps_snapshot INTEGER NOT NULL CHECK (commission_bps_snapshot >= 0 AND commission_bps_snapshot <= 10000),
      commission_amount INTEGER NOT NULL CHECK (commission_amount >= 0),
      delivery_address TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      scheduled_for TEXT,
      payment_method TEXT NOT NULL DEFAULT 'CASH' CHECK (payment_method IN ('CASH', 'CARD_ON_DELIVERY')),
      note TEXT NOT NULL DEFAULT '',
      cancel_reason TEXT NOT NULL DEFAULT '',
      accepted_at TEXT,
      preparing_at TEXT,
      delivering_at TEXT,
      completed_at TEXT,
      cancelled_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      catalog_item_id TEXT REFERENCES catalog_items(id) ON DELETE SET NULL,
      item_name TEXT NOT NULL,
      unit_price INTEGER NOT NULL CHECK (unit_price >= 0),
      quantity INTEGER NOT NULL CHECK (quantity > 0),
      line_total INTEGER NOT NULL CHECK (line_total >= 0)
    );

    CREATE TABLE IF NOT EXISTS system_debt_ledger (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
      order_id TEXT UNIQUE REFERENCES orders(id) ON DELETE RESTRICT,
      entry_type TEXT NOT NULL CHECK (entry_type IN ('COMMISSION_CHARGE', 'SYSTEM_SETTLEMENT')),
      amount INTEGER NOT NULL,
      commission_bps INTEGER NOT NULL DEFAULT 0,
      order_subtotal INTEGER NOT NULL DEFAULT 0,
      description TEXT NOT NULL,
      created_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      actor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      details_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS seed_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS promo_codes (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL DEFAULT '',
      discount_type TEXT NOT NULL CHECK (discount_type IN ('PERCENT', 'FIXED')),
      discount_value INTEGER NOT NULL CHECK (discount_value > 0),
      min_order_amount INTEGER NOT NULL DEFAULT 0 CHECK (min_order_amount >= 0),
      max_discount_amount INTEGER,
      usage_limit INTEGER,
      used_count INTEGER NOT NULL DEFAULT 0 CHECK (used_count >= 0),
      expires_at TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS order_reviews (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      customer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
      comment TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_addresses (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      label TEXT NOT NULL DEFAULT 'Uy',
      address_line TEXT NOT NULL,
      latitude REAL,
      longitude REAL,
      note TEXT NOT NULL DEFAULT '',
      is_default INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS push_tokens (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token TEXT NOT NULL UNIQUE,
      platform TEXT NOT NULL CHECK (platform IN ('ios', 'android', 'web')),
      device_name TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS support_tickets (
      id TEXT PRIMARY KEY,
      user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      order_id TEXT REFERENCES orders(id) ON DELETE SET NULL,
      contact_phone TEXT NOT NULL DEFAULT '',
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'REPLIED', 'RESOLVED')),
      admin_reply TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user ON refresh_tokens(user_id);
    CREATE INDEX IF NOT EXISTS idx_businesses_type_active ON businesses(type, is_active);
    CREATE INDEX IF NOT EXISTS idx_businesses_owner ON businesses(owner_id);
    CREATE INDEX IF NOT EXISTS idx_catalog_business ON catalog_items(business_id, is_available);
    CREATE INDEX IF NOT EXISTS idx_orders_customer ON orders(customer_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_orders_business_status ON orders(business_id, status, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);
    CREATE INDEX IF NOT EXISTS idx_ledger_business ON system_debt_ledger(business_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_promotions_active ON promotions(is_active, sort_order ASC);
    CREATE INDEX IF NOT EXISTS idx_promo_codes_code ON promo_codes(code, is_active);
    CREATE INDEX IF NOT EXISTS idx_reviews_business ON order_reviews(business_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_user_addresses_user ON user_addresses(user_id, is_default DESC, updated_at DESC);
    CREATE INDEX IF NOT EXISTS idx_push_tokens_user ON push_tokens(user_id);
    CREATE INDEX IF NOT EXISTS idx_support_tickets_status ON support_tickets(status, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_support_tickets_user ON support_tickets(user_id, created_at DESC);
  `);

  // Backward-compatible column migrations for existing local DBs
  if (db.dialect === 'sqlite') {
    const bizColumns = await db.all<{ name: string }>(
      'PRAGMA table_info(businesses)'
    );
    if (!bizColumns.some((c) => c.name === 'is_featured')) {
      await db.exec(
        'ALTER TABLE businesses ADD COLUMN is_featured INTEGER NOT NULL DEFAULT 0;'
      );
    }
    if (!bizColumns.some((c) => c.name === 'image_url')) {
      await db.exec('ALTER TABLE businesses ADD COLUMN image_url TEXT;');
    }
    if (!bizColumns.some((c) => c.name === 'telegram_chat_id')) {
      await db.exec('ALTER TABLE businesses ADD COLUMN telegram_chat_id TEXT;');
    }

    const itemColumns = await db.all<{ name: string }>(
      'PRAGMA table_info(catalog_items)'
    );
    if (!itemColumns.some((c) => c.name === 'image_url')) {
      await db.exec('ALTER TABLE catalog_items ADD COLUMN image_url TEXT;');
    }

    const orderColumns = await db.all<{ name: string }>(
      'PRAGMA table_info(orders)'
    );
    if (!orderColumns.some((c) => c.name === 'promo_code')) {
      await db.exec('ALTER TABLE orders ADD COLUMN promo_code TEXT;');
    }
    if (!orderColumns.some((c) => c.name === 'discount_amount')) {
      await db.exec(
        'ALTER TABLE orders ADD COLUMN discount_amount INTEGER NOT NULL DEFAULT 0;'
      );
    }
  } else {
    await db.exec(`
      ALTER TABLE businesses ADD COLUMN IF NOT EXISTS is_featured INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE businesses ADD COLUMN IF NOT EXISTS image_url TEXT;
      ALTER TABLE businesses ADD COLUMN IF NOT EXISTS telegram_chat_id TEXT;
      ALTER TABLE catalog_items ADD COLUMN IF NOT EXISTS image_url TEXT;
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS promo_code TEXT;
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS discount_amount INTEGER NOT NULL DEFAULT 0;
    `);
  }
}
