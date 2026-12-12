import { Router } from 'express';
import { isDevOtpModeEnabled, isFirebaseAuthConfigured } from '../auth.ts';
import { db, isPostgres } from '../db.ts';
import { getPublicPaymentConfig } from '../payments.ts';

export const publicRouter = Router();

export async function hydrateProducts(productRows: Array<Record<string, unknown>>) {
  if (productRows.length === 0) return [];
  const ids = productRows.map((p) => Number(p.id));
  const placeholders = ids.map(() => '?').join(',');
  const images = await db.query<{
    id: number;
    product_id: number;
    image_url: string;
    sort_order: number;
    is_primary: number | boolean;
  }>(
    `SELECT id, product_id, image_url, sort_order, is_primary FROM product_images WHERE product_id IN (${placeholders}) ORDER BY is_primary DESC, sort_order ASC, id ASC`,
    ids
  );

  const imageMap = new Map<number, Array<{ id: number; image_url: string; sort_order: number; is_primary: boolean }>>();
  for (const img of images) {
    const pid = Number(img.product_id);
    const list = imageMap.get(pid) || [];
    list.push({
      id: Number(img.id),
      image_url: img.image_url,
      sort_order: Number(img.sort_order),
      is_primary: Boolean(img.is_primary),
    });
    imageMap.set(pid, list);
  }

  return productRows.map((row) => {
    let specs: Record<string, string> = {};
    try {
      specs = JSON.parse(String(row.specifications_json || '{}'));
    } catch {
      specs = {};
    }
    const imgs = imageMap.get(Number(row.id)) || [];
    return {
      id: Number(row.id),
      sku: String(row.sku),
      name: String(row.name),
      slug: String(row.slug),
      brand: String(row.brand),
      model: String(row.model || ''),
      category_id: Number(row.category_id),
      category_name: String(row.category_name || ''),
      category_slug: String(row.category_slug || ''),
      description: String(row.description || ''),
      original_price_paise: Number(row.original_price_paise),
      selling_price_paise: Number(row.selling_price_paise),
      stock_quantity: Number(row.stock_quantity),
      specifications: specs,
      warranty_info: String(row.warranty_info || ''),
      is_featured: Boolean(row.is_featured),
      is_trending: Boolean(row.is_trending),
      is_best_seller: Boolean(row.is_best_seller),
      is_new_arrival: Boolean(row.is_new_arrival),
      is_recommended: Boolean(row.is_recommended),
      is_demo_pricing: Boolean(row.is_demo_pricing),
      availability_status: String(row.availability_status),
      is_active: Boolean(row.is_active),
      sales_count: Number(row.sales_count || 0),
      images: imgs,
      primary_image: imgs[0]?.image_url || null,
      created_at: row.created_at,
      updated_at: row.updated_at,
    };
  });
}

publicRouter.get('/storefront', async (_req, res) => {
  try {
    const settingsRows = await db.query<{ setting_key: string; setting_value: string }>(
      'SELECT setting_key, setting_value FROM site_settings'
    );
    const settings: Record<string, string> = {};
    for (const row of settingsRows) {
      settings[row.setting_key] = row.setting_value;
    }

    const activeFlag = isPostgres ? 'TRUE' : '1';
    const categories = await db.query(
      `SELECT c.id, c.name, c.slug, c.description, c.image_url, c.sort_order, c.is_visible,
              COUNT(p.id) as product_count
       FROM categories c
       LEFT JOIN products p ON p.category_id = c.id AND p.is_active = ${activeFlag}
       WHERE c.is_visible = ${activeFlag}
       GROUP BY c.id
       ORDER BY c.sort_order ASC, c.id ASC`
    );

    const promotions = await db.query(
      `SELECT id, title, subtitle, badge_text, cta_label, cta_link, image_url, discount_code, discount_percent, min_order_paise, placement, sort_order
       FROM promotions
       WHERE is_active = ${activeFlag}
       ORDER BY sort_order ASC, id DESC`
    );

    const catalogBrands = await db.query<{ brand: string }>(
      `SELECT DISTINCT brand FROM products WHERE is_active = ${activeFlag} ORDER BY brand ASC`
    );

    res.json({
      settings,
      categories: categories.map((c) => ({
        ...c,
        product_count: Number((c as Record<string, unknown>).product_count || 0),
        is_visible: Boolean((c as Record<string, unknown>).is_visible),
      })),
      promotions,
      catalogBrands: catalogBrands.map((b) => b.brand),
      paymentConfig: getPublicPaymentConfig(),
      authConfig: {
        firebaseConfigured: isFirebaseAuthConfigured(),
        devOtpMode: isDevOtpModeEnabled(),
      },
    });
  } catch (err) {
    console.error('Storefront load error:', err);
    res.status(500).json({ error: 'Unable to load storefront configuration.' });
  }
});

publicRouter.get('/products', async (req, res) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(48, Math.max(1, Number(req.query.limit) || 12));
    const offset = (page - 1) * limit;

    const search = String(req.query.search || '').trim();
    const category = String(req.query.category || '').trim();
    const brand = String(req.query.brand || '').trim();
    const minPriceInr = Number(req.query.minPrice || 0);
    const maxPriceInr = Number(req.query.maxPrice || 0);
    const flag = String(req.query.flag || '').trim();
    const sort = String(req.query.sort || 'newest').trim();

    const activeFlag = isPostgres ? 'TRUE' : '1';
    const where: string[] = [`p.is_active = ${activeFlag}`];
    const params: unknown[] = [];

    if (search) {
      const likeOp = isPostgres ? 'ILIKE' : 'LIKE';
      const pattern = `%${search}%`;
      where.push(`(p.name ${likeOp} ? OR p.brand ${likeOp} ? OR p.model ${likeOp} ? OR p.description ${likeOp} ? OR p.sku ${likeOp} ? OR c.name ${likeOp} ?)`);
      params.push(pattern, pattern, pattern, pattern, pattern, pattern);
    }

    if (category && category !== 'all') {
      if (/^\d+$/.test(category)) {
        where.push('p.category_id = ?');
        params.push(Number(category));
      } else {
        where.push('c.slug = ?');
        params.push(category);
      }
    }

    if (brand && brand !== 'all') {
      where.push('LOWER(p.brand) = LOWER(?)');
      params.push(brand);
    }

    if (minPriceInr > 0) {
      where.push('p.selling_price_paise >= ?');
      params.push(Math.round(minPriceInr * 100));
    }

    if (maxPriceInr > 0) {
      where.push('p.selling_price_paise <= ?');
      params.push(Math.round(maxPriceInr * 100));
    }

    if (flag === 'featured') where.push(`p.is_featured = ${activeFlag}`);
    else if (flag === 'trending') where.push(`p.is_trending = ${activeFlag}`);
    else if (flag === 'best_seller') where.push(`p.is_best_seller = ${activeFlag}`);
    else if (flag === 'new_arrival') where.push(`p.is_new_arrival = ${activeFlag}`);
    else if (flag === 'recommended') where.push(`p.is_recommended = ${activeFlag}`);
    else if (flag === 'deals') where.push('p.original_price_paise > p.selling_price_paise');

    const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';

    let orderBy = 'p.created_at DESC, p.id DESC';
    if (sort === 'price_asc') orderBy = 'p.selling_price_paise ASC, p.id DESC';
    else if (sort === 'price_desc') orderBy = 'p.selling_price_paise DESC, p.id DESC';
    else if (sort === 'popularity') orderBy = 'p.sales_count DESC, p.is_best_seller DESC, p.id DESC';

    const countRow = await db.get<{ total: number | string }>(
      `SELECT COUNT(*) as total FROM products p JOIN categories c ON c.id = p.category_id ${whereSql}`,
      params
    );
    const total = Number(countRow?.total || 0);

    const rows = await db.query(
      `SELECT p.*, c.name as category_name, c.slug as category_slug
       FROM products p
       JOIN categories c ON c.id = p.category_id
       ${whereSql}
       ORDER BY ${orderBy}
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    const items = await hydrateProducts(rows);

    const brandFacets = await db.query<{ brand: string; count: number | string }>(
      `SELECT p.brand, COUNT(*) as count FROM products p WHERE p.is_active = ${activeFlag} GROUP BY p.brand ORDER BY p.brand ASC`
    );

    res.json({
      items,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      facets: {
        brands: brandFacets.map((b) => ({ brand: b.brand, count: Number(b.count) })),
      },
    });
  } catch (err) {
    console.error('Products query error:', err);
    res.status(500).json({ error: 'Unable to fetch products.' });
  }
});

publicRouter.get('/products/:idOrSlug', async (req, res) => {
  try {
    const param = String(req.params.idOrSlug || '').trim();
    const activeFlag = isPostgres ? 'TRUE' : '1';
    const isId = /^\d+$/.test(param);

    const row = await db.get(
      `SELECT p.*, c.name as category_name, c.slug as category_slug
       FROM products p
       JOIN categories c ON c.id = p.category_id
       WHERE p.is_active = ${activeFlag} AND ${isId ? 'p.id = ?' : 'p.slug = ?'}`,
      [isId ? Number(param) : param]
    );

    if (!row) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    const [product] = await hydrateProducts([row]);

    const reviews = await db.query(
      `SELECT id, customer_name, rating, title, comment, is_verified_purchase, created_at
       FROM reviews WHERE product_id = ? ORDER BY created_at DESC`,
      [product.id]
    );

    const relatedRows = await db.query(
      `SELECT p.*, c.name as category_name, c.slug as category_slug
       FROM products p
       JOIN categories c ON c.id = p.category_id
       WHERE p.is_active = ${activeFlag} AND p.category_id = ? AND p.id != ?
       ORDER BY p.is_featured DESC, p.sales_count DESC
       LIMIT 4`,
      [product.category_id, product.id]
    );
    const related = await hydrateProducts(relatedRows);

    const offers = await db.query(
      `SELECT id, title, subtitle, discount_code, discount_percent, min_order_paise
       FROM promotions
       WHERE is_active = ${activeFlag} AND discount_code != ''
       ORDER BY discount_percent DESC`
    );

    res.json({
      product,
      reviews: reviews.map((r) => ({
        ...r,
        is_verified_purchase: Boolean((r as Record<string, unknown>).is_verified_purchase),
      })),
      related,
      offers,
    });
  } catch (err) {
    console.error('Product detail error:', err);
    res.status(500).json({ error: 'Unable to fetch product details.' });
  }
});

publicRouter.post('/newsletter', async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    const existing = await db.get('SELECT id FROM newsletter_subscribers WHERE email = ?', [email]);
    if (!existing) {
      await db.run('INSERT INTO newsletter_subscribers (email) VALUES (?)', [email]);
    }
    res.json({ ok: true, message: 'Subscribed to GadgetKart hardware updates.' });
  } catch (err) {
    console.error('Newsletter error:', err);
    res.status(500).json({ error: 'Unable to save subscription.' });
  }
});
