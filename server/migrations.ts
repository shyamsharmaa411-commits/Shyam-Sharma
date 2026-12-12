import { db, isPostgres } from './db.ts';
import { CATEGORIES_20, seed520DemoProducts } from './seedCatalog.ts';

const DEFAULT_SETTINGS: Record<string, string> = {
  site_name: 'GadgetKart',
  announcement_enabled: '1',
  announcement_text: 'DEMO STOREFRONT · All preloaded sample products are set to ₹1 Demo / Sample Pricing for evaluation · Configure real pricing in Admin before live orders',
  announcement_link: '#catalog',
  hero_kicker: 'Precision Consumer Hardware · India',
  hero_title: 'Engineered electronics, delivered with verified warranty.',
  hero_subtitle: 'Explore 520+ curated smartphones, workstations, studio audio, monitors, consoles, and accessories with Indian GST billing and verified UPI checkout.',
  hero_cta_label: 'Explore 520+ Products',
  hero_cta_link: '#catalog',
  hero_secondary_label: 'View Active Offers',
  hero_secondary_link: '#offers',
  hero_image_url: '/src/assets/images/hero_studio_backdrop_1797043815712.jpg',
  featured_section_title: 'Featured Hardware',
  trending_section_title: 'Trending Releases',
  bestseller_section_title: 'Most Ordered Gear',
  new_arrivals_section_title: 'New Arrivals',
  recommended_section_title: 'Recommended For Your Desk',
  offers_section_title: 'Active Storefront Offers',
  offer_banner_image_url: '/src/assets/images/promo_editorial_backdrop_1797043816767.jpg',
  brands_showcase_json: JSON.stringify(['Apple', 'Samsung', 'Sony', 'ASUS', 'Logitech', 'Anker', 'Bose', 'Nothing', 'SanDisk', 'DJI', 'Keychron', 'BenQ']),
  featured_categories_json: JSON.stringify(['smartphones', 'laptops', 'smart-watches', 'headphones', 'monitors', 'gaming-consoles']),
  newsletter_title: 'Hardware dispatch & restock alerts',
  newsletter_subtitle: 'Receive verified launch dates, restock notifications, and firmware notes. Zero spam.',
  free_shipping_threshold_paise: '199900',
  flat_shipping_fee_paise: '9900',
  demo_pricing_banner_text: 'DEMO / SAMPLE PRICING: Sample products are listed at ₹1 solely for demonstration and checkout testing. Real market prices must be configured by the administrator before accepting live commercial orders.',
  footer_about: 'GadgetKart is an Indian precision electronics storefront dedicated to genuine manufacturer-warranted hardware, transparent GST invoicing, and verified UPI & card checkout.',
  contact_email: 'support@gadgetkart.in',
  contact_phone: '+91 80 4123 8900',
  contact_address: '100 Feet Road, Indiranagar, Bengaluru, Karnataka 560038',
  social_instagram: 'https://instagram.com',
  social_youtube: 'https://youtube.com',
  social_x: 'https://x.com',
};

async function columnExists(tableName: string, columnName: string): Promise<boolean> {
  if (isPostgres) {
    const row = await db.get<{ column_name: string }>(
      `SELECT column_name FROM information_schema.columns WHERE table_name = ? AND column_name = ?`,
      [tableName, columnName]
    );
    return Boolean(row);
  }
  const cols = await db.query<{ name: string }>(`PRAGMA table_info(${tableName})`);
  return cols.some((c) => c.name === columnName);
}

export async function runMigrations(): Promise<void> {
  const autoInc = isPostgres ? 'SERIAL PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
  const tsDefault = isPostgres ? 'TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP' : "TEXT DEFAULT (datetime('now'))";
  const boolTrue = isPostgres ? 'BOOLEAN DEFAULT TRUE' : 'INTEGER DEFAULT 1';
  const boolFalse = isPostgres ? 'BOOLEAN DEFAULT FALSE' : 'INTEGER DEFAULT 0';

  await db.execRaw(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at ${tsDefault}
    );
  `);

  const applied = await db.query<{ version: number }>('SELECT version FROM schema_migrations');
  const appliedSet = new Set(applied.map((r) => Number(r.version)));

  if (!appliedSet.has(1)) {
    const ddl = `
      CREATE TABLE IF NOT EXISTS users (
        id ${autoInc},
        firebase_uid TEXT UNIQUE,
        mobile TEXT UNIQUE NOT NULL,
        name TEXT DEFAULT '',
        email TEXT DEFAULT '',
        is_disabled ${boolFalse},
        created_at ${tsDefault},
        updated_at ${tsDefault}
      );

      CREATE TABLE IF NOT EXISTS admins (
        id ${autoInc},
        email TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'super_admin',
        is_active ${boolTrue},
        last_login_at TEXT,
        created_at ${tsDefault}
      );

      CREATE TABLE IF NOT EXISTS categories (
        id ${autoInc},
        name TEXT NOT NULL,
        slug TEXT UNIQUE NOT NULL,
        description TEXT DEFAULT '',
        image_url TEXT DEFAULT '',
        sort_order INTEGER DEFAULT 0,
        is_visible ${boolTrue},
        created_at ${tsDefault}
      );

      CREATE TABLE IF NOT EXISTS products (
        id ${autoInc},
        sku TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        slug TEXT UNIQUE NOT NULL,
        brand TEXT NOT NULL,
        model TEXT DEFAULT '',
        category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
        description TEXT DEFAULT '',
        original_price_paise INTEGER NOT NULL,
        selling_price_paise INTEGER NOT NULL,
        stock_quantity INTEGER NOT NULL DEFAULT 0,
        specifications_json TEXT DEFAULT '{}',
        warranty_info TEXT DEFAULT '1 Year Manufacturer Warranty',
        is_featured ${boolFalse},
        is_trending ${boolFalse},
        is_best_seller ${boolFalse},
        is_new_arrival ${boolFalse},
        is_recommended ${boolFalse},
        is_demo_pricing ${boolFalse},
        availability_status TEXT NOT NULL DEFAULT 'in_stock',
        is_active ${boolTrue},
        sales_count INTEGER NOT NULL DEFAULT 0,
        created_at ${tsDefault},
        updated_at ${tsDefault}
      );

      CREATE TABLE IF NOT EXISTS product_images (
        id ${autoInc},
        product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
        image_url TEXT NOT NULL,
        sort_order INTEGER DEFAULT 0,
        is_primary ${boolFalse},
        created_at ${tsDefault}
      );

      CREATE TABLE IF NOT EXISTS cart_items (
        id ${autoInc},
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        guest_token TEXT,
        product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
        quantity INTEGER NOT NULL DEFAULT 1,
        updated_at ${tsDefault}
      );

      CREATE TABLE IF NOT EXISTS wishlist_items (
        id ${autoInc},
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
        created_at ${tsDefault},
        UNIQUE(user_id, product_id)
      );

      CREATE TABLE IF NOT EXISTS addresses (
        id ${autoInc},
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        full_name TEXT NOT NULL,
        mobile TEXT NOT NULL,
        line1 TEXT NOT NULL,
        line2 TEXT DEFAULT '',
        landmark TEXT DEFAULT '',
        city TEXT NOT NULL,
        state TEXT NOT NULL,
        pin_code TEXT NOT NULL,
        is_default ${boolFalse},
        created_at ${tsDefault},
        updated_at ${tsDefault}
      );

      CREATE TABLE IF NOT EXISTS orders (
        id ${autoInc},
        order_number TEXT UNIQUE NOT NULL,
        idempotency_key TEXT UNIQUE,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        customer_name TEXT NOT NULL,
        mobile TEXT NOT NULL,
        address_snapshot_json TEXT NOT NULL,
        order_notes TEXT DEFAULT '',
        promo_code TEXT DEFAULT '',
        subtotal_paise INTEGER NOT NULL,
        discount_paise INTEGER NOT NULL DEFAULT 0,
        shipping_paise INTEGER NOT NULL DEFAULT 0,
        total_paise INTEGER NOT NULL,
        payment_method TEXT NOT NULL,
        payment_status TEXT NOT NULL DEFAULT 'Pending',
        order_status TEXT NOT NULL DEFAULT 'Pending',
        tracking_code TEXT DEFAULT '',
        tracking_carrier TEXT DEFAULT '',
        payment_verified_at TEXT,
        created_at ${tsDefault},
        updated_at ${tsDefault}
      );

      CREATE TABLE IF NOT EXISTS order_items (
        id ${autoInc},
        order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
        product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
        product_name TEXT NOT NULL,
        sku TEXT NOT NULL,
        unit_price_paise INTEGER NOT NULL,
        quantity INTEGER NOT NULL,
        line_total_paise INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS payments (
        id ${autoInc},
        order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
        provider TEXT NOT NULL,
        provider_order_id TEXT DEFAULT '',
        provider_payment_id TEXT UNIQUE,
        amount_paise INTEGER NOT NULL,
        currency TEXT NOT NULL DEFAULT 'INR',
        status TEXT NOT NULL DEFAULT 'Pending',
        upi_utr_reference TEXT DEFAULT '',
        signature_verified ${boolFalse},
        raw_payload_json TEXT DEFAULT '{}',
        verified_by_admin_id INTEGER REFERENCES admins(id) ON DELETE SET NULL,
        verified_at TEXT,
        created_at ${tsDefault},
        updated_at ${tsDefault}
      );

      CREATE TABLE IF NOT EXISTS notifications (
        id ${autoInc},
        recipient_type TEXT NOT NULL,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        message TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'order',
        order_id INTEGER REFERENCES orders(id) ON DELETE CASCADE,
        is_read ${boolFalse},
        channel_log_json TEXT DEFAULT '{}',
        created_at ${tsDefault}
      );

      CREATE TABLE IF NOT EXISTS reviews (
        id ${autoInc},
        product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        customer_name TEXT NOT NULL,
        rating INTEGER NOT NULL,
        title TEXT NOT NULL,
        comment TEXT NOT NULL,
        is_verified_purchase ${boolFalse},
        created_at ${tsDefault},
        UNIQUE(product_id, user_id)
      );

      CREATE TABLE IF NOT EXISTS promotions (
        id ${autoInc},
        title TEXT NOT NULL,
        subtitle TEXT DEFAULT '',
        badge_text TEXT DEFAULT '',
        cta_label TEXT DEFAULT 'Shop Offer',
        cta_link TEXT DEFAULT '#catalog',
        image_url TEXT DEFAULT '',
        discount_code TEXT DEFAULT '',
        discount_percent INTEGER DEFAULT 0,
        min_order_paise INTEGER DEFAULT 0,
        placement TEXT NOT NULL DEFAULT 'offer_banner',
        is_active ${boolTrue},
        sort_order INTEGER DEFAULT 0,
        created_at ${tsDefault},
        updated_at ${tsDefault}
      );

      CREATE TABLE IF NOT EXISTS site_settings (
        setting_key TEXT PRIMARY KEY,
        setting_value TEXT NOT NULL,
        updated_at ${tsDefault}
      );

      CREATE TABLE IF NOT EXISTS inventory_logs (
        id ${autoInc},
        product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
        delta INTEGER NOT NULL,
        reason TEXT NOT NULL,
        reference_order_id INTEGER REFERENCES orders(id) ON DELETE SET NULL,
        actor_admin_id INTEGER REFERENCES admins(id) ON DELETE SET NULL,
        created_at ${tsDefault}
      );

      CREATE TABLE IF NOT EXISTS newsletter_subscribers (
        id ${autoInc},
        email TEXT UNIQUE NOT NULL,
        created_at ${tsDefault}
      );

      CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_id);
      CREATE INDEX IF NOT EXISTS idx_products_brand ON products(brand);
      CREATE INDEX IF NOT EXISTS idx_products_price ON products(selling_price_paise);
      CREATE INDEX IF NOT EXISTS idx_products_active ON products(is_active);
      CREATE INDEX IF NOT EXISTS idx_product_images_product ON product_images(product_id);
      CREATE INDEX IF NOT EXISTS idx_cart_user ON cart_items(user_id);
      CREATE INDEX IF NOT EXISTS idx_cart_guest ON cart_items(guest_token);
      CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id);
      CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(order_status, payment_status);
      CREATE INDEX IF NOT EXISTS idx_payments_order ON payments(order_id);
      CREATE INDEX IF NOT EXISTS idx_notifications_recipient ON notifications(recipient_type, user_id, is_read);
      CREATE INDEX IF NOT EXISTS idx_reviews_product ON reviews(product_id);
    `;

    await db.execRaw(ddl);
    await db.run('INSERT INTO schema_migrations (version, name) VALUES (?, ?)', [1, 'initial_relational_schema']);
  }

  // Migration v2: Additive schema upgrade for product model, demo pricing flag, 20 categories, and 520 preloaded sample SKUs
  if (!appliedSet.has(2)) {
    if (!(await columnExists('products', 'model'))) {
      await db.execRaw("ALTER TABLE products ADD COLUMN model TEXT DEFAULT ''");
    }
    if (!(await columnExists('products', 'is_demo_pricing'))) {
      await db.execRaw(`ALTER TABLE products ADD COLUMN is_demo_pricing ${boolFalse}`);
    }

    await db.transaction(async (tx) => {
      // Preserve existing category IDs (e.g. rename 'speakers' -> 'bluetooth-speakers' if present)
      const oldSpeakers = await tx.get<{ id: number }>('SELECT id FROM categories WHERE slug = ?', ['speakers']);
      if (oldSpeakers) {
        const bsCat = CATEGORIES_20.find((c) => c.slug === 'bluetooth-speakers')!;
        await tx.run(
          'UPDATE categories SET name = ?, slug = ?, description = ?, image_url = ?, sort_order = ? WHERE id = ?',
          [bsCat.name, bsCat.slug, bsCat.description, bsCat.image_url, bsCat.sort_order, oldSpeakers.id]
        );
      }

      for (const c of CATEGORIES_20) {
        const existing = await tx.get<{ id: number; image_url: string }>(
          'SELECT id, image_url FROM categories WHERE slug = ?',
          [c.slug]
        );
        if (existing) {
          await tx.run(
            'UPDATE categories SET name = ?, description = ?, image_url = COALESCE(NULLIF(image_url, \'\'), ?), sort_order = ? WHERE id = ?',
            [c.name, c.description, c.image_url, c.sort_order, existing.id]
          );
        } else {
          await tx.run(
            'INSERT INTO categories (name, slug, description, image_url, sort_order, is_visible) VALUES (?, ?, ?, ?, ?, ?)',
            [c.name, c.slug, c.description, c.image_url, c.sort_order, isPostgres ? true : 1]
          );
        }
      }

      await seed520DemoProducts(tx);
    });

    await db.run('INSERT INTO schema_migrations (version, name) VALUES (?, ?)', [2, 'upgrade_20_categories_and_520_demo_products']);
  }

  // Seed default site settings if missing (preserves any existing custom admin edits)
  for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) {
    const existing = await db.get('SELECT setting_key FROM site_settings WHERE setting_key = ?', [k]);
    if (!existing) {
      await db.run('INSERT INTO site_settings (setting_key, setting_value) VALUES (?, ?)', [k, v]);
    }
  }

  // Seed default editable promotion slots if empty
  const promoCount = await db.get<{ count: number | string }>('SELECT COUNT(*) as count FROM promotions');
  if (Number(promoCount?.count || 0) === 0) {
    await db.run(
      `INSERT INTO promotions (title, subtitle, badge_text, cta_label, cta_link, image_url, discount_code, discount_percent, min_order_paise, placement, is_active, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        'Studio Acoustics & Creator Hardware',
        'Use code STUDIO10 on orders above ₹5,000 for an instant 10% verified checkout privilege.',
        'Limited Storefront Offer',
        'Browse Audio & Studio',
        '#catalog',
        '/src/assets/images/promo_editorial_backdrop_1797043816767.jpg',
        'STUDIO10',
        10,
        500000,
        'offer_banner',
        isPostgres ? true : 1,
        1,
      ]
    );
  }
}
