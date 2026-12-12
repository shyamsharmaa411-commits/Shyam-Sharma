import crypto from 'crypto';
import fs from 'fs';
import { parse } from 'csv-parse/sync';
import { Router } from 'express';
import {
  clearAuthCookie,
  hashPassword,
  isSafeUrl,
  rateLimit,
  requireAdmin,
  setAuthCookie,
  signSessionToken,
  verifyPassword,
} from '../auth.ts';
import type { AuthenticatedRequest } from '../auth.ts';
import { db, isPostgres } from '../db.ts';
import { notifyCustomer } from '../notifications.ts';
import { uploadProductImages, uploadSiteImage, verifyImageMagicBytes } from '../uploads.ts';
import { hydrateProducts } from './public.ts';

export const adminRouter = Router();

function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

// --- Admin First-Run Setup & Login ---
adminRouter.get('/bootstrap-status', async (_req, res) => {
  const envEmail = process.env.ADMIN_INITIAL_EMAIL?.trim();
  const envPass = process.env.ADMIN_INITIAL_PASSWORD?.trim();
  const row = await db.get<{ count: number | string }>('SELECT COUNT(*) as count FROM admins');
  const adminCount = Number(row?.count || 0);
  res.json({
    needsSetup: adminCount === 0 && !(envEmail && envPass),
    hasEnvCredentials: Boolean(envEmail && envPass),
  });
});

adminRouter.post('/setup', rateLimit('admin_setup', 10, 60_000), async (req, res) => {
  try {
    const envEmail = process.env.ADMIN_INITIAL_EMAIL?.trim();
    const envPass = process.env.ADMIN_INITIAL_PASSWORD?.trim();
    if (envEmail && envPass) {
      res.status(403).json({ error: 'Admin account is already configured via environment variables.' });
      return;
    }

    const countRow = await db.get<{ count: number | string }>('SELECT COUNT(*) as count FROM admins');
    if (Number(countRow?.count || 0) > 0) {
      res.status(403).json({ error: 'Initial admin account has already been claimed.' });
      return;
    }

    const name = String(req.body?.name || 'Store Administrator').trim().slice(0, 100);
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 8) {
      res.status(400).json({ error: 'Provide a valid admin email and a password of at least 8 characters.' });
      return;
    }

    const passwordHash = hashPassword(password);
    const inserted = await db.run(
      'INSERT INTO admins (email, name, password_hash, role) VALUES (?, ?, ?, ?)',
      [email, name, passwordHash, 'super_admin']
    );

    const token = signSessionToken({ sub: inserted.lastInsertRowid, role: 'admin', adminRole: 'super_admin' });
    setAuthCookie(res, req, 'gk_admin_session', token, 1000 * 60 * 60 * 12);

    res.status(201).json({
      token: `adm_${token}`,
      admin: { id: inserted.lastInsertRowid, email, name, role: 'super_admin' },
    });
  } catch (err) {
    console.error('Admin setup error:', err);
    res.status(500).json({ error: 'Unable to claim admin account.' });
  }
});

adminRouter.post('/login', rateLimit('admin_login', 12, 60_000), async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    if (!email || !password) {
      res.status(400).json({ error: 'Admin email and password are required.' });
      return;
    }

    const envEmail = process.env.ADMIN_INITIAL_EMAIL?.trim().toLowerCase();
    const envPass = process.env.ADMIN_INITIAL_PASSWORD?.trim();

    let admin = await db.get<{
      id: number;
      email: string;
      name: string;
      password_hash: string;
      role: string;
      is_active: number | boolean;
    }>('SELECT id, email, name, password_hash, role, is_active FROM admins WHERE LOWER(email) = ?', [email]);

    // Configured env credentials always authorize or bootstrap the primary super_admin
    if (envEmail && envPass && email === envEmail) {
      const a = Buffer.from(password);
      const b = Buffer.from(envPass);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        res.status(401).json({ error: 'Invalid admin credentials.' });
        return;
      }
      if (!admin) {
        const hash = hashPassword(envPass);
        const ins = await db.run('INSERT INTO admins (email, name, password_hash, role) VALUES (?, ?, ?, ?)', [
          envEmail,
          'Primary Administrator',
          hash,
          'super_admin',
        ]);
        admin = { id: ins.lastInsertRowid, email: envEmail, name: 'Primary Administrator', password_hash: hash, role: 'super_admin', is_active: true };
      }
    } else {
      if (!admin || !admin.is_active || !verifyPassword(password, admin.password_hash)) {
        res.status(401).json({ error: 'Invalid admin email or password.' });
        return;
      }
    }

    await db.run('UPDATE admins SET last_login_at = CURRENT_TIMESTAMP WHERE id = ?', [admin.id]);
    const token = signSessionToken({ sub: admin.id, role: 'admin', adminRole: admin.role });
    setAuthCookie(res, req, 'gk_admin_session', token, 1000 * 60 * 60 * 12);

    res.json({
      token: `adm_${token}`,
      admin: { id: admin.id, email: admin.email, name: admin.name, role: admin.role },
    });
  } catch (err) {
    console.error('Admin login error:', err);
    res.status(500).json({ error: 'Admin sign-in failed.' });
  }
});

adminRouter.post('/logout', (req, res) => {
  clearAuthCookie(res, req, 'gk_admin_session');
  res.json({ ok: true });
});

adminRouter.get('/me', requireAdmin, (req: AuthenticatedRequest, res) => {
  res.json({ admin: req.admin });
});

// --- Admin Overview Dashboard ---
adminRouter.get('/dashboard', requireAdmin, async (_req, res) => {
  const activeFlag = isPostgres ? 'TRUE' : '1';
  const totalOrdersRow = await db.get<{ count: number | string }>('SELECT COUNT(*) as count FROM orders');
  const paidSalesRow = await db.get<{ total: number | string }>(
    "SELECT COALESCE(SUM(total_paise), 0) as total FROM orders WHERE payment_status = 'Paid'"
  );
  const pendingOrdersRow = await db.get<{ count: number | string }>(
    "SELECT COUNT(*) as count FROM orders WHERE order_status IN ('Pending', 'Confirmed', 'Processing', 'Packed', 'Shipped', 'Out for Delivery')"
  );
  const completedOrdersRow = await db.get<{ count: number | string }>(
    "SELECT COUNT(*) as count FROM orders WHERE order_status = 'Delivered'"
  );
  const totalProductsRow = await db.get<{ count: number | string }>(
    `SELECT COUNT(*) as count FROM products WHERE is_active = ${activeFlag}`
  );
  const totalCategoriesRow = await db.get<{ count: number | string }>('SELECT COUNT(*) as count FROM categories');
  const demoPricedRow = await db.get<{ count: number | string }>(
    `SELECT COUNT(*) as count FROM products WHERE is_active = ${activeFlag} AND is_demo_pricing = ${activeFlag}`
  );
  const lowStockRows = await db.query(
    `SELECT id, sku, name, stock_quantity, selling_price_paise FROM products WHERE is_active = ${activeFlag} AND stock_quantity <= 5 ORDER BY stock_quantity ASC LIMIT 12`
  );
  const recentOrders = await db.query(
    `SELECT o.id, o.order_number, o.customer_name, o.mobile, o.total_paise, o.payment_status, o.order_status, o.created_at
     FROM orders o ORDER BY o.id DESC LIMIT 10`
  );
  const unreadAlertsRow = await db.get<{ count: number | string }>(
    `SELECT COUNT(*) as count FROM notifications WHERE recipient_type = 'admin' AND is_read = ${isPostgres ? 'FALSE' : '0'}`
  );

  res.json({
    kpis: {
      totalOrders: Number(totalOrdersRow?.count || 0),
      totalSalesPaise: Number(paidSalesRow?.total || 0),
      pendingOrders: Number(pendingOrdersRow?.count || 0),
      completedOrders: Number(completedOrdersRow?.count || 0),
      totalProducts: Number(totalProductsRow?.count || 0),
      totalCategories: Number(totalCategoriesRow?.count || 0),
      demoPricedProducts: Number(demoPricedRow?.count || 0),
      lowStockCount: lowStockRows.length,
      unreadAlerts: Number(unreadAlertsRow?.count || 0),
    },
    lowStockProducts: lowStockRows,
    recentOrders,
  });
});

// --- Product Management & Image Uploads ---
adminRouter.post('/upload/product-images', requireAdmin, (req, res) => {
  uploadProductImages.array('images', 8)(req, res, (err) => {
    if (err) {
      res.status(400).json({ error: err.message || 'Image upload failed.' });
      return;
    }
    const files = (req.files as Express.Multer.File[]) || [];
    const urls: string[] = [];
    for (const f of files) {
      if (!verifyImageMagicBytes(f.path)) {
        fs.unlinkSync(f.path);
        res.status(400).json({ error: 'Uploaded file failed image signature verification.' });
        return;
      }
      urls.push(`/uploads/products/${f.filename}`);
    }
    res.json({ urls });
  });
});

adminRouter.post('/upload/site-image', requireAdmin, (req, res) => {
  uploadSiteImage.single('image')(req, res, (err) => {
    if (err) {
      res.status(400).json({ error: err.message || 'Banner image upload failed.' });
      return;
    }
    const f = req.file;
    if (!f) {
      res.status(400).json({ error: 'No image file uploaded.' });
      return;
    }
    if (!verifyImageMagicBytes(f.path)) {
      fs.unlinkSync(f.path);
      res.status(400).json({ error: 'Invalid image file.' });
      return;
    }
    res.json({ url: `/uploads/site/${f.filename}` });
  });
});

adminRouter.get('/products', requireAdmin, async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));
  const offset = (page - 1) * limit;
  const search = String(req.query.search || '').trim();
  const where: string[] = [];
  const params: unknown[] = [];

  if (search) {
    const likeOp = isPostgres ? 'ILIKE' : 'LIKE';
    const p = `%${search}%`;
    where.push(`(p.name ${likeOp} ? OR p.sku ${likeOp} ? OR p.brand ${likeOp} ? OR p.model ${likeOp} ?)`);
    params.push(p, p, p, p);
  }
  const categoryFilter = String(req.query.category_id || '').trim();
  if (categoryFilter && /^\d+$/.test(categoryFilter)) {
    where.push('p.category_id = ?');
    params.push(Number(categoryFilter));
  }

  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const totalRow = await db.get<{ total: number | string }>(
    `SELECT COUNT(*) as total FROM products p ${whereSql}`,
    params
  );
  const rows = await db.query(
    `SELECT p.*, c.name as category_name, c.slug as category_slug
     FROM products p JOIN categories c ON c.id = p.category_id
     ${whereSql}
     ORDER BY p.id DESC LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
  const items = await hydrateProducts(rows);
  res.json({
    items,
    total: Number(totalRow?.total || 0),
    page,
    totalPages: Math.max(1, Math.ceil(Number(totalRow?.total || 0) / limit)),
  });
});

adminRouter.post('/products', requireAdmin, async (req: AuthenticatedRequest, res) => {
  try {
    const body = req.body || {};
    const name = String(body.name || '').trim();
    const sku = String(body.sku || '').trim().toUpperCase();
    const brand = String(body.brand || '').trim();
    const model = String(body.model || '').trim();
    const categoryId = Number(body.category_id);
    const description = String(body.description || '').trim();
    const originalPricePaise = Math.round(Number(body.original_price_inr || 0) * 100);
    const sellingPricePaise = Math.round(Number(body.selling_price_inr || 0) * 100);
    const stockQty = Math.max(0, Math.round(Number(body.stock_quantity || 0)));
    const warrantyInfo = String(body.warranty_info || '1 Year Manufacturer Warranty').trim();
    const isDemoPricing = Boolean(body.is_demo_pricing ?? (sellingPricePaise === 100));
    const specsObj = typeof body.specifications === 'object' && body.specifications ? body.specifications : {};
    const imageUrls: string[] = Array.isArray(body.images)
      ? body.images.map((u: unknown) => String(u).trim()).filter((u: string) => u && isSafeUrl(u))
      : [];

    if (!name || !sku || !brand || !categoryId || sellingPricePaise <= 0 || originalPricePaise <= 0) {
      res.status(400).json({ error: 'Product name, SKU, brand, category, and positive INR prices are required.' });
      return;
    }

    const baseSlug = slugify(`${brand}-${name}-${sku}`);
    const existingSku = await db.get('SELECT id FROM products WHERE sku = ?', [sku]);
    if (existingSku) {
      res.status(409).json({ error: `A product with SKU ${sku} already exists.` });
      return;
    }

    const boolVal = (v: unknown) => (isPostgres ? Boolean(v) : v ? 1 : 0);

    const productId = await db.transaction(async (tx) => {
      const ins = await tx.run(
        `INSERT INTO products (
          sku, name, slug, brand, model, category_id, description, original_price_paise, selling_price_paise,
          stock_quantity, specifications_json, warranty_info, is_featured, is_trending, is_best_seller,
          is_new_arrival, is_recommended, is_demo_pricing, availability_status, is_active
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          sku,
          name,
          baseSlug,
          brand,
          model,
          categoryId,
          description,
          originalPricePaise,
          sellingPricePaise,
          stockQty,
          JSON.stringify(specsObj),
          warrantyInfo,
          boolVal(body.is_featured),
          boolVal(body.is_trending),
          boolVal(body.is_best_seller),
          boolVal(body.is_new_arrival),
          boolVal(body.is_recommended),
          boolVal(isDemoPricing),
          stockQty > 0 ? 'in_stock' : 'out_of_stock',
          boolVal(body.is_active !== false),
        ]
      );
      const pid = ins.lastInsertRowid;

      for (let i = 0; i < imageUrls.length; i += 1) {
        await tx.run('INSERT INTO product_images (product_id, image_url, sort_order, is_primary) VALUES (?, ?, ?, ?)', [
          pid,
          imageUrls[i],
          i,
          boolVal(i === 0),
        ]);
      }

      if (stockQty > 0) {
        await tx.run(
          'INSERT INTO inventory_logs (product_id, delta, reason, actor_admin_id) VALUES (?, ?, ?, ?)',
          [pid, stockQty, 'Initial product stock', req.admin!.id]
        );
      }

      return pid;
    });

    const row = await db.get(
      'SELECT p.*, c.name as category_name, c.slug as category_slug FROM products p JOIN categories c ON c.id = p.category_id WHERE p.id = ?',
      [productId]
    );
    const [hydrated] = await hydrateProducts(row ? [row] : []);
    res.status(201).json({ product: hydrated });
  } catch (err) {
    console.error('Create product error:', err);
    res.status(500).json({ error: 'Unable to create product.' });
  }
});

adminRouter.patch('/products/:id', requireAdmin, async (req: AuthenticatedRequest, res) => {
  try {
    const id = Number(req.params.id);
    const existing = await db.get<{ id: number; stock_quantity: number }>('SELECT id, stock_quantity FROM products WHERE id = ?', [id]);
    if (!existing) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    const body = req.body || {};
    const name = String(body.name || '').trim();
    const sku = String(body.sku || '').trim().toUpperCase();
    const brand = String(body.brand || '').trim();
    const model = String(body.model || '').trim();
    const categoryId = Number(body.category_id);
    const description = String(body.description || '').trim();
    const originalPricePaise = Math.round(Number(body.original_price_inr || 0) * 100);
    const sellingPricePaise = Math.round(Number(body.selling_price_inr || 0) * 100);
    const stockQty = Math.max(0, Math.round(Number(body.stock_quantity ?? existing.stock_quantity)));
    const warrantyInfo = String(body.warranty_info || '1 Year Manufacturer Warranty').trim();
    const isDemoPricing = Boolean(body.is_demo_pricing ?? (sellingPricePaise === 100));
    const specsObj = typeof body.specifications === 'object' && body.specifications ? body.specifications : {};
    const boolVal = (v: unknown) => (isPostgres ? Boolean(v) : v ? 1 : 0);

    await db.transaction(async (tx) => {
      await tx.run(
        `UPDATE products SET
          sku = ?, name = ?, brand = ?, model = ?, category_id = ?, description = ?,
          original_price_paise = ?, selling_price_paise = ?, stock_quantity = ?,
          specifications_json = ?, warranty_info = ?, is_featured = ?, is_trending = ?,
          is_best_seller = ?, is_new_arrival = ?, is_recommended = ?, is_demo_pricing = ?,
          availability_status = ?, is_active = ?, updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [
          sku,
          name,
          brand,
          model,
          categoryId,
          description,
          originalPricePaise,
          sellingPricePaise,
          stockQty,
          JSON.stringify(specsObj),
          warrantyInfo,
          boolVal(body.is_featured),
          boolVal(body.is_trending),
          boolVal(body.is_best_seller),
          boolVal(body.is_new_arrival),
          boolVal(body.is_recommended),
          boolVal(isDemoPricing),
          stockQty > 0 ? 'in_stock' : 'out_of_stock',
          boolVal(body.is_active !== false),
          id,
        ]
      );

      if (Array.isArray(body.images)) {
        const imageUrls = body.images.map((u: unknown) => String(u).trim()).filter((u: string) => u && isSafeUrl(u));
        await tx.run('DELETE FROM product_images WHERE product_id = ?', [id]);
        for (let i = 0; i < imageUrls.length; i += 1) {
          await tx.run('INSERT INTO product_images (product_id, image_url, sort_order, is_primary) VALUES (?, ?, ?, ?)', [
            id,
            imageUrls[i],
            i,
            boolVal(i === 0),
          ]);
        }
      }

      const delta = stockQty - existing.stock_quantity;
      if (delta !== 0) {
        await tx.run('INSERT INTO inventory_logs (product_id, delta, reason, actor_admin_id) VALUES (?, ?, ?, ?)', [
          id,
          delta,
          'Admin inventory update',
          req.admin!.id,
        ]);
      }
    });

    const row = await db.get(
      'SELECT p.*, c.name as category_name, c.slug as category_slug FROM products p JOIN categories c ON c.id = p.category_id WHERE p.id = ?',
      [id]
    );
    const [hydrated] = await hydrateProducts(row ? [row] : []);
    res.json({ product: hydrated });
  } catch (err) {
    console.error('Update product error:', err);
    res.status(500).json({ error: 'Unable to update product.' });
  }
});

adminRouter.delete('/products/:id', requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const hasOrders = await db.get('SELECT id FROM order_items WHERE product_id = ? LIMIT 1', [id]);
    if (hasOrders) {
      // Preserve referential order integrity by archiving instead of deleting historical order references
      await db.run('UPDATE products SET is_active = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [
        isPostgres ? false : 0,
        id,
      ]);
      res.json({ ok: true, archived: true });
      return;
    }
    await db.run('DELETE FROM products WHERE id = ?', [id]);
    res.json({ ok: true });
  } catch (err) {
    console.error('Delete product error:', err);
    res.status(500).json({ error: 'Unable to remove product.' });
  }
});

adminRouter.post('/products/bulk-delete', requireAdmin, async (req, res) => {
  try {
    const rawIds = Array.isArray(req.body?.ids) ? req.body.ids : [];
    const ids = rawIds.map((v: unknown) => Number(v)).filter((n: number) => Number.isInteger(n) && n > 0);
    if (ids.length === 0) {
      res.status(400).json({ error: 'No product IDs selected for deletion.' });
      return;
    }

    const result = await db.transaction(async (tx) => {
      let deleted = 0;
      let archived = 0;
      for (const id of ids) {
        const hasOrders = await tx.get('SELECT id FROM order_items WHERE product_id = ? LIMIT 1', [id]);
        if (hasOrders) {
          await tx.run('UPDATE products SET is_active = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [
            isPostgres ? false : 0,
            id,
          ]);
          archived += 1;
        } else {
          const info = await tx.run('DELETE FROM products WHERE id = ?', [id]);
          if (info.changes > 0) deleted += 1;
        }
      }
      return { deleted, archived };
    });

    res.json({ ok: true, ...result });
  } catch (err) {
    console.error('Bulk delete error:', err);
    res.status(500).json({ error: 'Bulk product deletion failed.' });
  }
});

adminRouter.get('/inventory-logs', requireAdmin, async (_req, res) => {
  const logs = await db.query(
    `SELECT l.*, p.sku, p.name as product_name
     FROM inventory_logs l
     LEFT JOIN products p ON p.id = l.product_id
     ORDER BY l.id DESC LIMIT 60`
  );
  res.json({ logs });
});

// --- Bulk CSV Template, Import (500+ ready), and Export ---
const CSV_HEADERS = [
  'sku',
  'name',
  'brand',
  'model',
  'category',
  'description',
  'original_price_inr',
  'selling_price_inr',
  'stock_quantity',
  'warranty_info',
  'image_urls',
  'specifications_json',
  'is_featured',
  'is_trending',
  'is_best_seller',
  'is_new_arrival',
  'is_recommended',
  'is_demo_pricing',
];

function escapeCsvCell(val: unknown): string {
  const str = String(val ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

adminRouter.get('/products/csv-template', requireAdmin, (_req, res) => {
  const sampleRow = [
    'GK-AUDIO-001',
    'Example Studio Reference Headphones',
    'BrandName',
    'GK-REF-40',
    'Headphones',
    'Replace this example row with your genuine product catalogue data before importing.',
    '24990',
    '19990',
    '25',
    '1 Year Brand Warranty in India',
    '',
    '{"Driver":"40mm Dynamic","Connectivity":"USB-C / Bluetooth 5.3","Weight":"250g"}',
    'true',
    'false',
    'false',
    'true',
    'false',
    'false',
  ];
  const csvContent = `${CSV_HEADERS.join(',')}\n${sampleRow.map(escapeCsvCell).join(',')}\n`;
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="gadgetkart_products_template.csv"');
  res.send(csvContent);
});

adminRouter.get('/products/csv-export', requireAdmin, async (_req, res) => {
  const rows = await db.query(
    `SELECT p.*, c.name as category_name FROM products p JOIN categories c ON c.id = p.category_id ORDER BY p.id ASC`
  );
  const hydrated = await hydrateProducts(rows);
  const lines = [CSV_HEADERS.join(',')];
  for (const p of hydrated) {
    lines.push(
      [
        p.sku,
        p.name,
        p.brand,
        p.model || '',
        p.category_name,
        p.description,
        (p.original_price_paise / 100).toFixed(2),
        (p.selling_price_paise / 100).toFixed(2),
        p.stock_quantity,
        p.warranty_info,
        p.images.map((i) => i.image_url).join('|'),
        JSON.stringify(p.specifications),
        p.is_featured,
        p.is_trending,
        p.is_best_seller,
        p.is_new_arrival,
        p.is_recommended,
        p.is_demo_pricing,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="gadgetkart_products_export.csv"');
  res.send(lines.join('\n'));
});

adminRouter.post('/products/csv-import', requireAdmin, async (req: AuthenticatedRequest, res) => {
  try {
    const csvText = String(req.body?.csv || '');
    if (!csvText.trim()) {
      res.status(400).json({ error: 'CSV content is empty.' });
      return;
    }

    const records = parse(csvText, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
    }) as Array<Record<string, string>>;

    if (records.length === 0) {
      res.status(400).json({ error: 'No product rows found in CSV.' });
      return;
    }

    const categories = await db.query<{ id: number; name: string; slug: string }>('SELECT id, name, slug FROM categories');
    const catByName = new Map<string, number>();
    for (const c of categories) {
      catByName.set(c.name.toLowerCase(), c.id);
      catByName.set(c.slug.toLowerCase(), c.id);
    }

    const boolVal = (v: unknown) => {
      const s = String(v ?? '').trim().toLowerCase();
      const truthy = s === 'true' || s === '1' || s === 'yes';
      return isPostgres ? truthy : truthy ? 1 : 0;
    };

    const summary = await db.transaction(async (tx) => {
      let created = 0;
      let updated = 0;
      const errors: string[] = [];

      for (let i = 0; i < records.length; i += 1) {
        const row = records[i];
        const rowNum = i + 2;
        const sku = String(row.sku || '').trim().toUpperCase();
        const name = String(row.name || '').trim();
        const brand = String(row.brand || '').trim();
        const model = String(row.model || '').trim();
        const catRaw = String(row.category || '').trim().toLowerCase();
        const categoryId = catByName.get(catRaw);
        const origPaise = Math.round(Number(row.original_price_inr || 0) * 100);
        const sellPaise = Math.round(Number(row.selling_price_inr || 0) * 100);
        const stockQty = Math.max(0, Math.round(Number(row.stock_quantity || 0)));

        if (!sku || !name || !brand || !categoryId || sellPaise <= 0 || origPaise <= 0) {
          errors.push(`Row ${rowNum}: Missing/invalid SKU, name, brand, category ("${row.category || ''}"), or INR price.`);
          continue;
        }

        let specsJson = '{}';
        try {
          if (row.specifications_json) {
            specsJson = JSON.stringify(JSON.parse(row.specifications_json));
          }
        } catch {
          specsJson = '{}';
        }

        const isDemoFlag =
          row.is_demo_pricing !== undefined && row.is_demo_pricing !== ''
            ? boolVal(row.is_demo_pricing)
            : boolVal(sellPaise === 100);

        const existing = await tx.get<{ id: number }>('SELECT id FROM products WHERE sku = ?', [sku]);
        let productId: number;
        if (existing) {
          await tx.run(
            `UPDATE products SET
              name = ?, brand = ?, model = ?, category_id = ?, description = ?, original_price_paise = ?,
              selling_price_paise = ?, stock_quantity = ?, specifications_json = ?, warranty_info = ?,
              is_featured = ?, is_trending = ?, is_best_seller = ?, is_new_arrival = ?, is_recommended = ?,
              is_demo_pricing = ?, availability_status = ?, is_active = ?, updated_at = CURRENT_TIMESTAMP
             WHERE id = ?`,
            [
              name,
              brand,
              model,
              categoryId,
              String(row.description || ''),
              origPaise,
              sellPaise,
              stockQty,
              specsJson,
              String(row.warranty_info || '1 Year Manufacturer Warranty'),
              boolVal(row.is_featured),
              boolVal(row.is_trending),
              boolVal(row.is_best_seller),
              boolVal(row.is_new_arrival),
              boolVal(row.is_recommended),
              isDemoFlag,
              stockQty > 0 ? 'in_stock' : 'out_of_stock',
              isPostgres ? true : 1,
              existing.id,
            ]
          );
          productId = existing.id;
          updated += 1;
        } else {
          const slug = `${slugify(`${brand}-${name}`)}-${slugify(sku)}`;
          const ins = await tx.run(
            `INSERT INTO products (
              sku, name, slug, brand, model, category_id, description, original_price_paise, selling_price_paise,
              stock_quantity, specifications_json, warranty_info, is_featured, is_trending, is_best_seller,
              is_new_arrival, is_recommended, is_demo_pricing, availability_status, is_active
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              sku,
              name,
              slug,
              brand,
              model,
              categoryId,
              String(row.description || ''),
              origPaise,
              sellPaise,
              stockQty,
              specsJson,
              String(row.warranty_info || '1 Year Manufacturer Warranty'),
              boolVal(row.is_featured),
              boolVal(row.is_trending),
              boolVal(row.is_best_seller),
              boolVal(row.is_new_arrival),
              boolVal(row.is_recommended),
              isDemoFlag,
              stockQty > 0 ? 'in_stock' : 'out_of_stock',
              isPostgres ? true : 1,
            ]
          );
          productId = ins.lastInsertRowid;
          created += 1;
        }

        const urls = String(row.image_urls || '')
          .split('|')
          .map((u) => u.trim())
          .filter((u) => u && isSafeUrl(u));
        if (urls.length > 0) {
          await tx.run('DELETE FROM product_images WHERE product_id = ?', [productId]);
          for (let imgIdx = 0; imgIdx < urls.length; imgIdx += 1) {
            await tx.run('INSERT INTO product_images (product_id, image_url, sort_order, is_primary) VALUES (?, ?, ?, ?)', [
              productId,
              urls[imgIdx],
              imgIdx,
              isPostgres ? imgIdx === 0 : imgIdx === 0 ? 1 : 0,
            ]);
          }
        }
      }

      return { created, updated, errors, totalProcessed: records.length };
    });

    res.json(summary);
  } catch (err) {
    console.error('CSV import error:', err);
    res.status(400).json({ error: 'Unable to parse CSV file. Ensure it matches the GadgetKart CSV template.' });
  }
});

// --- Full Category Management (CRUD + Reorder + Image Upload) ---
adminRouter.get('/categories', requireAdmin, async (_req, res) => {
  const activeFlag = isPostgres ? 'TRUE' : '1';
  const rows = await db.query(
    `SELECT c.*, COUNT(p.id) as product_count
     FROM categories c
     LEFT JOIN products p ON p.category_id = c.id AND p.is_active = ${activeFlag}
     GROUP BY c.id
     ORDER BY c.sort_order ASC, c.id ASC`
  );
  res.json({
    categories: rows.map((r) => ({
      ...r,
      is_visible: Boolean((r as Record<string, unknown>).is_visible),
      product_count: Number((r as Record<string, unknown>).product_count || 0),
    })),
  });
});

adminRouter.post('/categories', requireAdmin, async (req, res) => {
  try {
    const name = String(req.body?.name || '').trim();
    const slug = slugify(String(req.body?.slug || name));
    const description = String(req.body?.description || '').trim();
    const imageUrl = String(req.body?.image_url || '').trim();
    const sortOrder = Number(req.body?.sort_order ?? 99);
    const isVisible = req.body?.is_visible !== false;

    if (!name || !slug) {
      res.status(400).json({ error: 'Category name is required.' });
      return;
    }
    if (!isSafeUrl(imageUrl)) {
      res.status(400).json({ error: 'Invalid category image URL.' });
      return;
    }
    const existing = await db.get('SELECT id FROM categories WHERE slug = ?', [slug]);
    if (existing) {
      res.status(409).json({ error: 'A category with this slug already exists.' });
      return;
    }

    const ins = await db.run(
      'INSERT INTO categories (name, slug, description, image_url, sort_order, is_visible) VALUES (?, ?, ?, ?, ?, ?)',
      [name, slug, description, imageUrl, sortOrder, isPostgres ? isVisible : isVisible ? 1 : 0]
    );
    const created = await db.get('SELECT * FROM categories WHERE id = ?', [ins.lastInsertRowid]);
    res.status(201).json({ category: created });
  } catch (err) {
    console.error('Create category error:', err);
    res.status(500).json({ error: 'Unable to create category.' });
  }
});

adminRouter.patch('/categories/:id', requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  const existing = await db.get<{ name: string; slug: string; description: string; image_url: string; sort_order: number; is_visible: number | boolean }>(
    'SELECT * FROM categories WHERE id = ?',
    [id]
  );
  if (!existing) {
    res.status(404).json({ error: 'Category not found.' });
    return;
  }

  const name = String(req.body?.name ?? existing.name).trim();
  const slug = slugify(String(req.body?.slug ?? existing.slug));
  const description = String(req.body?.description ?? existing.description).trim();
  const imageUrl = String(req.body?.image_url ?? existing.image_url).trim();
  const sortOrder = Number(req.body?.sort_order ?? existing.sort_order);
  const isVisible = req.body?.is_visible !== undefined ? Boolean(req.body.is_visible) : Boolean(existing.is_visible);

  if (!isSafeUrl(imageUrl)) {
    res.status(400).json({ error: 'Invalid category image URL.' });
    return;
  }

  await db.run(
    'UPDATE categories SET name = ?, slug = ?, description = ?, image_url = ?, sort_order = ?, is_visible = ? WHERE id = ?',
    [name, slug, description, imageUrl, sortOrder, isPostgres ? isVisible : isVisible ? 1 : 0, id]
  );
  res.json({ ok: true });
});

adminRouter.delete('/categories/:id', requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  const prodCount = await db.get<{ count: number | string }>('SELECT COUNT(*) as count FROM products WHERE category_id = ?', [id]);
  if (Number(prodCount?.count || 0) > 0) {
    res.status(400).json({ error: 'Cannot delete a category that still contains products. Reassign or delete its products first.' });
    return;
  }
  await db.run('DELETE FROM categories WHERE id = ?', [id]);
  res.json({ ok: true });
});

adminRouter.post('/categories/reorder', requireAdmin, async (req, res) => {
  const orderedIds = Array.isArray(req.body?.orderedIds) ? req.body.orderedIds.map(Number) : [];
  await db.transaction(async (tx) => {
    for (let i = 0; i < orderedIds.length; i += 1) {
      await tx.run('UPDATE categories SET sort_order = ? WHERE id = ?', [i + 1, orderedIds[i]]);
    }
  });
  res.json({ ok: true });
});

adminRouter.get('/orders', requireAdmin, async (req, res) => {
  const search = String(req.query.search || '').trim();
  const status = String(req.query.status || '').trim();
  const paymentStatus = String(req.query.paymentStatus || '').trim();

  const where: string[] = [];
  const params: unknown[] = [];

  if (search) {
    const likeOp = isPostgres ? 'ILIKE' : 'LIKE';
    const p = `%${search}%`;
    where.push(`(o.order_number ${likeOp} ? OR o.customer_name ${likeOp} ? OR o.mobile ${likeOp} ? OR p.upi_utr_reference ${likeOp} ?)`);
    params.push(p, p, p, p);
  }
  if (status && status !== 'all') {
    where.push('o.order_status = ?');
    params.push(status);
  }
  if (paymentStatus && paymentStatus !== 'all') {
    where.push('o.payment_status = ?');
    params.push(paymentStatus);
  }

  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const orders = await db.query(
    `SELECT o.*, p.provider as payment_provider, p.provider_payment_id, p.upi_utr_reference, p.verified_at, p.verified_by_admin_id
     FROM orders o
     LEFT JOIN payments p ON p.order_id = o.id
     ${whereSql}
     ORDER BY o.id DESC LIMIT 100`,
    params
  );

  const ids = orders.map((o) => Number((o as Record<string, unknown>).id));
  const itemsByOrder = new Map<number, Array<Record<string, unknown>>>();
  if (ids.length > 0) {
    const placeholders = ids.map(() => '?').join(',');
    const items = await db.query(`SELECT * FROM order_items WHERE order_id IN (${placeholders})`, ids);
    for (const item of items) {
      const oid = Number((item as Record<string, unknown>).order_id);
      const list = itemsByOrder.get(oid) || [];
      list.push(item);
      itemsByOrder.set(oid, list);
    }
  }

  res.json({
    orders: orders.map((o) => {
      let address = {};
      try {
        address = JSON.parse(String((o as Record<string, unknown>).address_snapshot_json || '{}'));
      } catch {
        address = {};
      }
      return { ...o, address, items: itemsByOrder.get(Number((o as Record<string, unknown>).id)) || [] };
    }),
  });
});

adminRouter.patch('/orders/:id/status', requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  const orderStatus = String(req.body?.order_status || '').trim();
  const trackingCode = String(req.body?.tracking_code || '').trim();
  const trackingCarrier = String(req.body?.tracking_carrier || '').trim();

  const allowedStatuses = [
    'Pending',
    'Confirmed',
    'Processing',
    'Packed',
    'Shipped',
    'Out for Delivery',
    'Delivered',
    'Cancelled',
    'Returned',
  ];
  if (!allowedStatuses.includes(orderStatus)) {
    res.status(400).json({ error: 'Invalid order status.' });
    return;
  }

  const order = await db.get<{ id: number; user_id: number; order_number: string }>(
    'SELECT id, user_id, order_number FROM orders WHERE id = ?',
    [id]
  );
  if (!order) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }

  await db.run(
    'UPDATE orders SET order_status = ?, tracking_code = ?, tracking_carrier = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
    [orderStatus, trackingCode, trackingCarrier, id]
  );

  await notifyCustomer({
    userId: order.user_id,
    orderId: order.id,
    category: 'order_status',
    title: `Order ${order.order_number} · ${orderStatus}`,
    message: trackingCode
      ? `Your order status is now ${orderStatus}. Tracking (${trackingCarrier || 'Courier'}): ${trackingCode}`
      : `Your order status has been updated to ${orderStatus}.`,
  });

  res.json({ ok: true });
});

adminRouter.post('/orders/:id/verify-payment', requireAdmin, async (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const action = String(req.body?.action || 'mark_paid'); // mark_paid | mark_failed | mark_refunded
  const order = await db.get<{ id: number; user_id: number; order_number: string; total_paise: number }>(
    'SELECT id, user_id, order_number, total_paise FROM orders WHERE id = ?',
    [id]
  );
  if (!order) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }

  if (action === 'mark_paid') {
    await db.transaction(async (tx) => {
      await tx.run(
        `UPDATE payments SET status = 'Paid', verified_by_admin_id = ?, verified_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE order_id = ?`,
        [req.admin!.id, order.id]
      );
      await tx.run(
        `UPDATE orders SET payment_status = 'Paid', order_status = CASE WHEN order_status = 'Pending' THEN 'Confirmed' ELSE order_status END, payment_verified_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
        [order.id]
      );
    });
    await notifyCustomer({
      userId: order.user_id,
      orderId: order.id,
      category: 'payment',
      title: `Payment verified for ${order.order_number}`,
      message: `Your payment of ₹${(order.total_paise / 100).toLocaleString('en-IN')} has been verified by GadgetKart.`,
    });
  } else if (action === 'mark_failed') {
    await db.transaction(async (tx) => {
      await tx.run("UPDATE payments SET status = 'Failed', updated_at = CURRENT_TIMESTAMP WHERE order_id = ?", [order.id]);
      await tx.run("UPDATE orders SET payment_status = 'Failed', updated_at = CURRENT_TIMESTAMP WHERE id = ?", [order.id]);
    });
  } else if (action === 'mark_refunded') {
    await db.transaction(async (tx) => {
      await tx.run("UPDATE payments SET status = 'Refunded', updated_at = CURRENT_TIMESTAMP WHERE order_id = ?", [order.id]);
      await tx.run("UPDATE orders SET payment_status = 'Refunded', order_status = 'Cancelled', updated_at = CURRENT_TIMESTAMP WHERE id = ?", [
        order.id,
      ]);
    });
    await notifyCustomer({
      userId: order.user_id,
      orderId: order.id,
      category: 'refund',
      title: `Refund processed for ${order.order_number}`,
      message: `Your refund for order ${order.order_number} has been initiated.`,
    });
  } else {
    res.status(400).json({ error: 'Invalid payment verification action.' });
    return;
  }

  res.json({ ok: true });
});

// --- Customer Management ---
adminRouter.get('/customers', requireAdmin, async (_req, res) => {
  const rows = await db.query(
    `SELECT u.id, u.mobile, u.name, u.email, u.is_disabled, u.created_at,
            COUNT(o.id) as order_count,
            COALESCE(SUM(CASE WHEN o.payment_status = 'Paid' THEN o.total_paise ELSE 0 END), 0) as total_spent_paise
     FROM users u
     LEFT JOIN orders o ON o.user_id = u.id
     GROUP BY u.id
     ORDER BY u.id DESC LIMIT 200`
  );
  res.json({
    customers: rows.map((r) => ({
      ...r,
      is_disabled: Boolean((r as Record<string, unknown>).is_disabled),
      order_count: Number((r as Record<string, unknown>).order_count || 0),
      total_spent_paise: Number((r as Record<string, unknown>).total_spent_paise || 0),
    })),
  });
});

adminRouter.patch('/customers/:id/status', requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  const isDisabled = Boolean(req.body?.is_disabled);
  await db.run('UPDATE users SET is_disabled = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [
    isPostgres ? isDisabled : isDisabled ? 1 : 0,
    id,
  ]);
  res.json({ ok: true });
});

// --- Promotions & Website Content Management (CMS) ---
adminRouter.get('/promotions', requireAdmin, async (_req, res) => {
  const rows = await db.query('SELECT * FROM promotions ORDER BY sort_order ASC, id DESC');
  res.json({
    promotions: rows.map((r) => ({ ...r, is_active: Boolean((r as Record<string, unknown>).is_active) })),
  });
});

adminRouter.post('/promotions', requireAdmin, async (req, res) => {
  const b = req.body || {};
  const title = String(b.title || '').trim();
  if (!title) {
    res.status(400).json({ error: 'Promotion title is required.' });
    return;
  }
  const ctaLink = String(b.cta_link || '#catalog').trim();
  const imageUrl = String(b.image_url || '').trim();
  if (!isSafeUrl(ctaLink) || !isSafeUrl(imageUrl)) {
    res.status(400).json({ error: 'Invalid URL scheme.' });
    return;
  }
  const ins = await db.run(
    `INSERT INTO promotions (title, subtitle, badge_text, cta_label, cta_link, image_url, discount_code, discount_percent, min_order_paise, placement, is_active, sort_order)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      title,
      String(b.subtitle || ''),
      String(b.badge_text || ''),
      String(b.cta_label || 'Shop Offer'),
      ctaLink,
      imageUrl,
      String(b.discount_code || '').trim().toUpperCase(),
      Math.max(0, Math.min(90, Number(b.discount_percent || 0))),
      Math.max(0, Math.round(Number(b.min_order_inr || 0) * 100)),
      String(b.placement || 'offer_banner'),
      isPostgres ? b.is_active !== false : b.is_active !== false ? 1 : 0,
      Number(b.sort_order || 0),
    ]
  );
  const created = await db.get('SELECT * FROM promotions WHERE id = ?', [ins.lastInsertRowid]);
  res.status(201).json({ promotion: created });
});

adminRouter.patch('/promotions/:id', requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  const b = req.body || {};
  const ctaLink = String(b.cta_link || '#catalog').trim();
  const imageUrl = String(b.image_url || '').trim();
  if (!isSafeUrl(ctaLink) || !isSafeUrl(imageUrl)) {
    res.status(400).json({ error: 'Invalid URL scheme.' });
    return;
  }
  await db.run(
    `UPDATE promotions SET title = ?, subtitle = ?, badge_text = ?, cta_label = ?, cta_link = ?, image_url = ?, discount_code = ?, discount_percent = ?, min_order_paise = ?, is_active = ?, sort_order = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
    [
      String(b.title || '').trim(),
      String(b.subtitle || ''),
      String(b.badge_text || ''),
      String(b.cta_label || 'Shop Offer'),
      ctaLink,
      imageUrl,
      String(b.discount_code || '').trim().toUpperCase(),
      Math.max(0, Math.min(90, Number(b.discount_percent || 0))),
      Math.max(0, Math.round(Number(b.min_order_inr || 0) * 100)),
      isPostgres ? Boolean(b.is_active) : b.is_active ? 1 : 0,
      Number(b.sort_order || 0),
      id,
    ]
  );
  res.json({ ok: true });
});

adminRouter.delete('/promotions/:id', requireAdmin, async (req, res) => {
  await db.run('DELETE FROM promotions WHERE id = ?', [Number(req.params.id)]);
  res.json({ ok: true });
});

adminRouter.get('/settings', requireAdmin, async (_req, res) => {
  const rows = await db.query<{ setting_key: string; setting_value: string }>('SELECT setting_key, setting_value FROM site_settings');
  const settings: Record<string, string> = {};
  for (const r of rows) settings[r.setting_key] = r.setting_value;
  res.json({ settings });
});

adminRouter.put('/settings', requireAdmin, async (req, res) => {
  const updates = req.body?.settings;
  if (!updates || typeof updates !== 'object') {
    res.status(400).json({ error: 'Settings payload is required.' });
    return;
  }

  const urlKeys = ['announcement_link', 'hero_cta_link', 'hero_secondary_link', 'hero_image_url', 'offer_banner_image_url', 'social_instagram', 'social_youtube', 'social_x'];
  for (const k of urlKeys) {
    if (updates[k] !== undefined && !isSafeUrl(String(updates[k]))) {
      res.status(400).json({ error: `Invalid URL provided for ${k}.` });
      return;
    }
  }

  await db.transaction(async (tx) => {
    for (const [k, v] of Object.entries(updates)) {
      if (!/^[a-z0-9_]{2,64}$/.test(k)) continue;
      const val = String(v ?? '');
      const existing = await tx.get('SELECT setting_key FROM site_settings WHERE setting_key = ?', [k]);
      if (existing) {
        await tx.run('UPDATE site_settings SET setting_value = ?, updated_at = CURRENT_TIMESTAMP WHERE setting_key = ?', [val, k]);
      } else {
        await tx.run('INSERT INTO site_settings (setting_key, setting_value) VALUES (?, ?)', [k, val]);
      }
    }
  });

  res.json({ ok: true });
});

adminRouter.get('/notifications', requireAdmin, async (_req, res) => {
  const rows = await db.query("SELECT * FROM notifications WHERE recipient_type = 'admin' ORDER BY id DESC LIMIT 50");
  res.json({
    notifications: rows.map((n) => ({ ...n, is_read: Boolean((n as Record<string, unknown>).is_read) })),
  });
});

adminRouter.post('/notifications/read-all', requireAdmin, async (_req, res) => {
  await db.run("UPDATE notifications SET is_read = ? WHERE recipient_type = 'admin'", [isPostgres ? true : 1]);
  res.json({ ok: true });
});
