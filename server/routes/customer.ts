import crypto from 'crypto';
import { Router } from 'express';
import type { Request, Response } from 'express';
import {
  attachOptionalCustomer,
  clearAuthCookie,
  isDevOtpModeEnabled,
  normalizeIndianMobile,
  rateLimit,
  requestDevTestOtp,
  requireCustomer,
  setAuthCookie,
  signSessionToken,
  verifyDevTestOtp,
  verifyFirebasePhoneIdToken,
} from '../auth.ts';
import type { AuthenticatedRequest } from '../auth.ts';
import { db, isPostgres } from '../db.ts';
import { notifyAdmins, notifyCustomer } from '../notifications.ts';
import {
  buildManualUpiPayload,
  createCashfreeOrder,
  createRazorpayOrder,
  getActivePaymentProvider,
  verifyRazorpayCheckoutSignature,
} from '../payments.ts';
import { hydrateProducts } from './public.ts';

export const customerRouter = Router();

function getOrCreateGuestCartToken(req: Request, res: Response): string {
  const existing = req.cookies?.gk_guest_cart || req.headers['x-guest-cart'];
  if (typeof existing === 'string' && /^[a-zA-Z0-9_-]{16,64}$/.test(existing)) {
    return existing;
  }
  const fresh = crypto.randomBytes(16).toString('hex');
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const parts = [`gk_guest_cart=${fresh}`, 'Path=/', 'HttpOnly', `Max-Age=${60 * 60 * 24 * 30}`];
  if (isHttps) parts.push('Secure', 'SameSite=None', 'Partitioned');
  else parts.push('SameSite=Lax');
  res.append('Set-Cookie', parts.join('; '));
  return fresh;
}

async function mergeGuestCartToCustomer(guestToken: string | undefined, userId: number) {
  if (!guestToken) return;
  const guestRows = await db.query<{ id: number; product_id: number; quantity: number }>(
    'SELECT id, product_id, quantity FROM cart_items WHERE guest_token = ? AND user_id IS NULL',
    [guestToken]
  );
  for (const row of guestRows) {
    const existing = await db.get<{ id: number; quantity: number }>(
      'SELECT id, quantity FROM cart_items WHERE user_id = ? AND product_id = ?',
      [userId, row.product_id]
    );
    if (existing) {
      await db.run('UPDATE cart_items SET quantity = ? WHERE id = ?', [
        existing.quantity + row.quantity,
        existing.id,
      ]);
      await db.run('DELETE FROM cart_items WHERE id = ?', [row.id]);
    } else {
      await db.run('UPDATE cart_items SET user_id = ?, guest_token = NULL WHERE id = ?', [userId, row.id]);
    }
  }
}

async function buildCartSummary(userId: number | null, guestToken: string | null, promoCodeRaw = '') {
  const activeFlag = isPostgres ? 'TRUE' : '1';
  const rows = userId
    ? await db.query(
        `SELECT ci.id as cart_item_id, ci.quantity, p.*, c.name as category_name, c.slug as category_slug
         FROM cart_items ci
         JOIN products p ON p.id = ci.product_id
         JOIN categories c ON c.id = p.category_id
         WHERE ci.user_id = ? AND p.is_active = ${activeFlag}
         ORDER BY ci.id DESC`,
        [userId]
      )
    : guestToken
      ? await db.query(
          `SELECT ci.id as cart_item_id, ci.quantity, p.*, c.name as category_name, c.slug as category_slug
           FROM cart_items ci
           JOIN products p ON p.id = ci.product_id
           JOIN categories c ON c.id = p.category_id
           WHERE ci.guest_token = ? AND ci.user_id IS NULL AND p.is_active = ${activeFlag}
           ORDER BY ci.id DESC`,
          [guestToken]
        )
      : [];

  const hydrated = await hydrateProducts(rows);
  let subtotalPaise = 0;
  let totalMrpPaise = 0;
  let hasStockIssue = false;

  const items = hydrated.map((product, idx) => {
    const requestedQty = Math.max(1, Number((rows[idx] as Record<string, unknown>).quantity || 1));
    const availableStock = Math.max(0, product.stock_quantity);
    const inStock = availableStock >= requestedQty && availableStock > 0;
    if (!inStock) hasStockIssue = true;
    const lineTotalPaise = product.selling_price_paise * requestedQty;
    subtotalPaise += lineTotalPaise;
    totalMrpPaise += product.original_price_paise * requestedQty;
    return {
      product,
      quantity: requestedQty,
      in_stock: inStock,
      line_total_paise: lineTotalPaise,
    };
  });

  // Authoritative shipping & promo discount calculation on backend
  const thresholdRow = await db.get<{ setting_value: string }>(
    'SELECT setting_value FROM site_settings WHERE setting_key = ?',
    ['free_shipping_threshold_paise']
  );
  const flatFeeRow = await db.get<{ setting_value: string }>(
    'SELECT setting_value FROM site_settings WHERE setting_key = ?',
    ['flat_shipping_fee_paise']
  );
  const freeThreshold = Number(thresholdRow?.setting_value || 199900);
  const flatShipping = Number(flatFeeRow?.setting_value || 9900);
  const shippingPaise = subtotalPaise === 0 || subtotalPaise >= freeThreshold ? 0 : flatShipping;

  let discountPaise = 0;
  let appliedPromo: { code: string; discount_percent: number; title: string } | null = null;
  const code = promoCodeRaw.trim().toUpperCase();
  if (code && subtotalPaise > 0) {
    const promo = await db.get<{
      title: string;
      discount_code: string;
      discount_percent: number;
      min_order_paise: number;
    }>(
      `SELECT title, discount_code, discount_percent, min_order_paise FROM promotions
       WHERE UPPER(discount_code) = ? AND is_active = ${activeFlag}`,
      [code]
    );
    if (promo && subtotalPaise >= Number(promo.min_order_paise || 0) && promo.discount_percent > 0) {
      discountPaise = Math.round((subtotalPaise * promo.discount_percent) / 100);
      appliedPromo = {
        code: promo.discount_code,
        discount_percent: promo.discount_percent,
        title: promo.title,
      };
    }
  }

  const totalPaise = Math.max(0, subtotalPaise - discountPaise + shippingPaise);
  const hasDemoPricing = items.some((it) => Boolean(it.product.is_demo_pricing));
  return {
    items,
    subtotal_paise: subtotalPaise,
    mrp_savings_paise: Math.max(0, totalMrpPaise - subtotalPaise),
    discount_paise: discountPaise,
    shipping_paise: shippingPaise,
    free_shipping_threshold_paise: freeThreshold,
    total_paise: totalPaise,
    applied_promo: appliedPromo,
    has_stock_issue: hasStockIssue,
    has_demo_pricing: hasDemoPricing,
  };
}

// --- Customer Authentication (Firebase Phone Auth + Dev Test Mode) ---
customerRouter.post('/auth/firebase-login', rateLimit('auth_fb', 20, 60_000), async (req, res) => {
  try {
    const idToken = String(req.body?.idToken || '').trim();
    if (!idToken) {
      res.status(400).json({ error: 'Firebase ID token is required.' });
      return;
    }

    const verified = await verifyFirebasePhoneIdToken(idToken);
    const normalizedMobile = normalizeIndianMobile(verified.phoneNumber) || verified.phoneNumber;

    let user = await db.get<{ id: number; mobile: string; name: string; email: string; is_disabled: number | boolean }>(
      'SELECT id, mobile, name, email, is_disabled FROM users WHERE firebase_uid = ? OR mobile = ?',
      [verified.uid, normalizedMobile]
    );

    if (user?.is_disabled) {
      res.status(403).json({ error: 'This customer account has been disabled. Please contact GadgetKart support.' });
      return;
    }

    if (!user) {
      const inserted = await db.run(
        'INSERT INTO users (firebase_uid, mobile, name, email) VALUES (?, ?, ?, ?)',
        [verified.uid, normalizedMobile, '', '']
      );
      user = await db.get('SELECT id, mobile, name, email, is_disabled FROM users WHERE id = ?', [inserted.lastInsertRowid]);
    } else {
      await db.run('UPDATE users SET firebase_uid = ?, mobile = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [
        verified.uid,
        normalizedMobile,
        user.id,
      ]);
    }

    if (!user) throw new Error('User upsert failed');
    await mergeGuestCartToCustomer(req.cookies?.gk_guest_cart, user.id);

    const sessionToken = signSessionToken({ sub: user.id, role: 'customer', mobile: user.mobile });
    setAuthCookie(res, req, 'gk_customer_session', sessionToken, 1000 * 60 * 60 * 24 * 7);

    res.json({
      token: `cust_${sessionToken}`,
      user: { id: user.id, mobile: user.mobile, name: user.name, email: user.email },
    });
  } catch (err) {
    console.error('Firebase login verification error:', err);
    res.status(401).json({ error: 'Firebase phone token verification failed.' });
  }
});

customerRouter.post('/auth/dev-otp/request', rateLimit('auth_otp_req', 10, 60_000), async (req, res) => {
  if (!isDevOtpModeEnabled()) {
    res.status(403).json({ error: 'Development OTP mode is disabled when Firebase is configured or in production.' });
    return;
  }
  const normalized = normalizeIndianMobile(String(req.body?.mobile || ''));
  if (!normalized) {
    res.status(400).json({ error: 'Please enter a valid 10-digit Indian mobile number (+91).' });
    return;
  }
  const result = requestDevTestOtp(normalized);
  if (result.cooldownRemaining > 0) {
    res.status(429).json({
      error: `Please wait ${result.cooldownRemaining}s before requesting another OTP.`,
      cooldownRemaining: result.cooldownRemaining,
    });
    return;
  }
  console.log(`[GadgetKart Dev Test OTP] ${normalized} -> ${result.devPreviewCode}`);
  res.json({
    ok: true,
    mobile: normalized,
    cooldownSeconds: 30,
    devPreviewCode: result.devPreviewCode,
  });
});

customerRouter.post('/auth/dev-otp/verify', rateLimit('auth_otp_ver', 15, 60_000), async (req, res) => {
  if (!isDevOtpModeEnabled()) {
    res.status(403).json({ error: 'Development OTP mode is disabled.' });
    return;
  }
  const normalized = normalizeIndianMobile(String(req.body?.mobile || ''));
  const code = String(req.body?.otp || '').trim();
  if (!normalized || !/^\d{6}$/.test(code)) {
    res.status(400).json({ error: 'Enter a valid 10-digit Indian mobile number and 6-digit OTP.' });
    return;
  }
  if (!verifyDevTestOtp(normalized, code)) {
    res.status(401).json({ error: 'Invalid or expired OTP. Please request a new code.' });
    return;
  }

  let user = await db.get<{ id: number; mobile: string; name: string; email: string; is_disabled: number | boolean }>(
    'SELECT id, mobile, name, email, is_disabled FROM users WHERE mobile = ?',
    [normalized]
  );
  if (user?.is_disabled) {
    res.status(403).json({ error: 'This customer account has been disabled.' });
    return;
  }
  if (!user) {
    const inserted = await db.run('INSERT INTO users (mobile, name, email) VALUES (?, ?, ?)', [normalized, '', '']);
    user = await db.get('SELECT id, mobile, name, email, is_disabled FROM users WHERE id = ?', [inserted.lastInsertRowid]);
  }
  if (!user) throw new Error('User creation failed');
  await mergeGuestCartToCustomer(req.cookies?.gk_guest_cart, user.id);

  const sessionToken = signSessionToken({ sub: user.id, role: 'customer', mobile: user.mobile });
  setAuthCookie(res, req, 'gk_customer_session', sessionToken, 1000 * 60 * 60 * 24 * 7);

  res.json({
    token: `cust_${sessionToken}`,
    user: { id: user.id, mobile: user.mobile, name: user.name, email: user.email },
  });
});

customerRouter.post('/auth/logout', (req, res) => {
  clearAuthCookie(res, req, 'gk_customer_session');
  res.json({ ok: true });
});

// --- Customer Profile ---
customerRouter.get('/customer/me', attachOptionalCustomer, (req: AuthenticatedRequest, res) => {
  res.json({ user: req.customer || null });
});

customerRouter.patch('/customer/me', requireCustomer, async (req: AuthenticatedRequest, res) => {
  const name = String(req.body?.name || '').trim().slice(0, 100);
  const email = String(req.body?.email || '').trim().slice(0, 120);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Invalid email address format.' });
    return;
  }
  await db.run('UPDATE users SET name = ?, email = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [
    name,
    email,
    req.customer!.id,
  ]);
  res.json({ user: { ...req.customer!, name, email } });
});

// --- Saved Addresses CRUD ---
customerRouter.get('/customer/addresses', requireCustomer, async (req: AuthenticatedRequest, res) => {
  const rows = await db.query(
    'SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, id DESC',
    [req.customer!.id]
  );
  res.json({
    addresses: rows.map((r) => ({ ...r, is_default: Boolean((r as Record<string, unknown>).is_default) })),
  });
});

customerRouter.post('/customer/addresses', requireCustomer, async (req: AuthenticatedRequest, res) => {
  const fullName = String(req.body?.full_name || '').trim();
  const mobile = normalizeIndianMobile(String(req.body?.mobile || req.customer!.mobile));
  const line1 = String(req.body?.line1 || '').trim();
  const line2 = String(req.body?.line2 || '').trim();
  const landmark = String(req.body?.landmark || '').trim();
  const city = String(req.body?.city || '').trim();
  const state = String(req.body?.state || '').trim();
  const pinCode = String(req.body?.pin_code || '').trim();
  const isDefault = Boolean(req.body?.is_default);

  if (!fullName || !mobile || !line1 || !city || !state || !/^\d{6}$/.test(pinCode)) {
    res.status(400).json({ error: 'Complete name, valid mobile, address, city, state, and 6-digit PIN code are required.' });
    return;
  }

  if (isDefault) {
    await db.run('UPDATE addresses SET is_default = ? WHERE user_id = ?', [isPostgres ? false : 0, req.customer!.id]);
  }

  const inserted = await db.run(
    `INSERT INTO addresses (user_id, full_name, mobile, line1, line2, landmark, city, state, pin_code, is_default)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [req.customer!.id, fullName, mobile, line1, line2, landmark, city, state, pinCode, isPostgres ? isDefault : isDefault ? 1 : 0]
  );
  const created = await db.get('SELECT * FROM addresses WHERE id = ?', [inserted.lastInsertRowid]);
  res.status(201).json({ address: created });
});

customerRouter.patch('/customer/addresses/:id', requireCustomer, async (req: AuthenticatedRequest, res) => {
  const addrId = Number(req.params.id);
  const existing = await db.get('SELECT id FROM addresses WHERE id = ? AND user_id = ?', [addrId, req.customer!.id]);
  if (!existing) {
    res.status(404).json({ error: 'Address not found.' });
    return;
  }
  const fullName = String(req.body?.full_name || '').trim();
  const mobile = normalizeIndianMobile(String(req.body?.mobile || req.customer!.mobile));
  const line1 = String(req.body?.line1 || '').trim();
  const line2 = String(req.body?.line2 || '').trim();
  const landmark = String(req.body?.landmark || '').trim();
  const city = String(req.body?.city || '').trim();
  const state = String(req.body?.state || '').trim();
  const pinCode = String(req.body?.pin_code || '').trim();
  const isDefault = Boolean(req.body?.is_default);

  if (!fullName || !mobile || !line1 || !city || !state || !/^\d{6}$/.test(pinCode)) {
    res.status(400).json({ error: 'Valid address fields and 6-digit PIN code are required.' });
    return;
  }

  if (isDefault) {
    await db.run('UPDATE addresses SET is_default = ? WHERE user_id = ?', [isPostgres ? false : 0, req.customer!.id]);
  }

  await db.run(
    `UPDATE addresses SET full_name = ?, mobile = ?, line1 = ?, line2 = ?, landmark = ?, city = ?, state = ?, pin_code = ?, is_default = ?, updated_at = CURRENT_TIMESTAMP
     WHERE id = ? AND user_id = ?`,
    [fullName, mobile, line1, line2, landmark, city, state, pinCode, isPostgres ? isDefault : isDefault ? 1 : 0, addrId, req.customer!.id]
  );
  const updated = await db.get('SELECT * FROM addresses WHERE id = ?', [addrId]);
  res.json({ address: updated });
});

customerRouter.delete('/customer/addresses/:id', requireCustomer, async (req: AuthenticatedRequest, res) => {
  const addrId = Number(req.params.id);
  await db.run('DELETE FROM addresses WHERE id = ? AND user_id = ?', [addrId, req.customer!.id]);
  res.json({ ok: true });
});

// --- Shopping Cart ---
customerRouter.get('/cart', attachOptionalCustomer, async (req: AuthenticatedRequest, res) => {
  const promoCode = String(req.query.promo || '');
  const guestToken = req.customer ? null : getOrCreateGuestCartToken(req, res);
  const summary = await buildCartSummary(req.customer?.id || null, guestToken, promoCode);
  res.json(summary);
});

customerRouter.post('/cart', attachOptionalCustomer, async (req: AuthenticatedRequest, res) => {
  const productId = Number(req.body?.productId);
  const quantity = Math.max(1, Math.min(20, Number(req.body?.quantity || 1)));
  const activeFlag = isPostgres ? 'TRUE' : '1';
  const product = await db.get<{ id: number; stock_quantity: number }>(
    `SELECT id, stock_quantity FROM products WHERE id = ? AND is_active = ${activeFlag}`,
    [productId]
  );
  if (!product) {
    res.status(404).json({ error: 'Product is unavailable.' });
    return;
  }
  if (product.stock_quantity < 1) {
    res.status(400).json({ error: 'This product is currently out of stock.' });
    return;
  }

  const userId = req.customer?.id || null;
  const guestToken = userId ? null : getOrCreateGuestCartToken(req, res);

  const existing = userId
    ? await db.get<{ id: number; quantity: number }>('SELECT id, quantity FROM cart_items WHERE user_id = ? AND product_id = ?', [userId, productId])
    : await db.get<{ id: number; quantity: number }>('SELECT id, quantity FROM cart_items WHERE guest_token = ? AND user_id IS NULL AND product_id = ?', [guestToken, productId]);

  const nextQty = Math.min(product.stock_quantity, (existing?.quantity || 0) + quantity);
  if (existing) {
    await db.run('UPDATE cart_items SET quantity = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [nextQty, existing.id]);
  } else {
    await db.run('INSERT INTO cart_items (user_id, guest_token, product_id, quantity) VALUES (?, ?, ?, ?)', [
      userId,
      guestToken,
      productId,
      nextQty,
    ]);
  }

  const summary = await buildCartSummary(userId, guestToken);
  res.json(summary);
});

customerRouter.patch('/cart/:productId', attachOptionalCustomer, async (req: AuthenticatedRequest, res) => {
  const productId = Number(req.params.productId);
  const quantity = Number(req.body?.quantity || 0);
  const userId = req.customer?.id || null;
  const guestToken = userId ? null : getOrCreateGuestCartToken(req, res);

  if (quantity <= 0) {
    if (userId) await db.run('DELETE FROM cart_items WHERE user_id = ? AND product_id = ?', [userId, productId]);
    else await db.run('DELETE FROM cart_items WHERE guest_token = ? AND user_id IS NULL AND product_id = ?', [guestToken, productId]);
  } else {
    const product = await db.get<{ stock_quantity: number }>('SELECT stock_quantity FROM products WHERE id = ?', [productId]);
    if (!product || product.stock_quantity < quantity) {
      res.status(400).json({ error: `Only ${product?.stock_quantity ?? 0} units available in stock.` });
      return;
    }
    if (userId) {
      await db.run('UPDATE cart_items SET quantity = ?, updated_at = CURRENT_TIMESTAMP WHERE user_id = ? AND product_id = ?', [
        quantity,
        userId,
        productId,
      ]);
    } else {
      await db.run('UPDATE cart_items SET quantity = ?, updated_at = CURRENT_TIMESTAMP WHERE guest_token = ? AND user_id IS NULL AND product_id = ?', [
        quantity,
        guestToken,
        productId,
      ]);
    }
  }

  const summary = await buildCartSummary(userId, guestToken);
  res.json(summary);
});

customerRouter.delete('/cart/:productId', attachOptionalCustomer, async (req: AuthenticatedRequest, res) => {
  const productId = Number(req.params.productId);
  const userId = req.customer?.id || null;
  const guestToken = userId ? null : getOrCreateGuestCartToken(req, res);
  if (userId) await db.run('DELETE FROM cart_items WHERE user_id = ? AND product_id = ?', [userId, productId]);
  else await db.run('DELETE FROM cart_items WHERE guest_token = ? AND user_id IS NULL AND product_id = ?', [guestToken, productId]);
  const summary = await buildCartSummary(userId, guestToken);
  res.json(summary);
});

// --- Wishlist ---
customerRouter.get('/wishlist', requireCustomer, async (req: AuthenticatedRequest, res) => {
  const activeFlag = isPostgres ? 'TRUE' : '1';
  const rows = await db.query(
    `SELECT p.*, c.name as category_name, c.slug as category_slug
     FROM wishlist_items w
     JOIN products p ON p.id = w.product_id
     JOIN categories c ON c.id = p.category_id
     WHERE w.user_id = ? AND p.is_active = ${activeFlag}
     ORDER BY w.id DESC`,
    [req.customer!.id]
  );
  const items = await hydrateProducts(rows);
  res.json({ items });
});

customerRouter.post('/wishlist/:productId', requireCustomer, async (req: AuthenticatedRequest, res) => {
  const productId = Number(req.params.productId);
  const existing = await db.get('SELECT id FROM wishlist_items WHERE user_id = ? AND product_id = ?', [req.customer!.id, productId]);
  if (!existing) {
    await db.run('INSERT INTO wishlist_items (user_id, product_id) VALUES (?, ?)', [req.customer!.id, productId]);
  }
  res.json({ ok: true });
});

customerRouter.delete('/wishlist/:productId', requireCustomer, async (req: AuthenticatedRequest, res) => {
  const productId = Number(req.params.productId);
  await db.run('DELETE FROM wishlist_items WHERE user_id = ? AND product_id = ?', [req.customer!.id, productId]);
  res.json({ ok: true });
});

// --- Checkout & Order Creation ---
customerRouter.post('/orders/checkout', requireCustomer, rateLimit('checkout', 12, 60_000), async (req: AuthenticatedRequest, res) => {
  try {
    const customer = req.customer!;
    const address = req.body?.address || {};
    const customerName = String(address.full_name || customer.name || '').trim();
    const deliveryMobile = normalizeIndianMobile(String(address.mobile || customer.mobile)) || customer.mobile;
    const line1 = String(address.line1 || '').trim();
    const line2 = String(address.line2 || '').trim();
    const landmark = String(address.landmark || '').trim();
    const city = String(address.city || '').trim();
    const state = String(address.state || '').trim();
    const pinCode = String(address.pin_code || '').trim();
    const orderNotes = String(req.body?.order_notes || '').trim().slice(0, 500);
    const promoCode = String(req.body?.promo_code || '').trim().toUpperCase();
    const paymentMethod = String(req.body?.payment_method || 'UPI').trim();
    const idempotencyKey = String(req.body?.idempotency_key || '').trim() || crypto.randomUUID();
    const directItem = req.body?.buy_now_item as { productId: number; quantity: number } | undefined;

    if (!customerName || !line1 || !city || !state || !/^\d{6}$/.test(pinCode)) {
      res.status(400).json({ error: 'Please complete delivery name, address, city, state, and a valid 6-digit PIN code.' });
      return;
    }

    // Prevent duplicate order submissions via idempotency key
    const existingOrder = await db.get<{ order_number: string }>('SELECT order_number FROM orders WHERE idempotency_key = ?', [
      idempotencyKey,
    ]);
    if (existingOrder) {
      res.status(409).json({ error: 'Duplicate order submission detected.', order_number: existingOrder.order_number });
      return;
    }

    const activeFlag = isPostgres ? 'TRUE' : '1';
    const thresholdRow = await db.get<{ setting_value: string }>('SELECT setting_value FROM site_settings WHERE setting_key = ?', [
      'free_shipping_threshold_paise',
    ]);
    const flatFeeRow = await db.get<{ setting_value: string }>('SELECT setting_value FROM site_settings WHERE setting_key = ?', [
      'flat_shipping_fee_paise',
    ]);
    const freeThreshold = Number(thresholdRow?.setting_value || 199900);
    const flatShipping = Number(flatFeeRow?.setting_value || 9900);

    const createdResult = await db.transaction(async (tx) => {
      let requestedItems: Array<{ product_id: number; quantity: number }> = [];
      if (directItem?.productId) {
        requestedItems = [{ product_id: Number(directItem.productId), quantity: Math.max(1, Number(directItem.quantity || 1)) }];
      } else {
        requestedItems = await tx.query<{ product_id: number; quantity: number }>(
          'SELECT product_id, quantity FROM cart_items WHERE user_id = ?',
          [customer.id]
        );
      }

      if (requestedItems.length === 0) {
        throw new Error('EMPTY_CART');
      }

      let subtotalPaise = 0;
      const lineItems: Array<{
        product_id: number;
        product_name: string;
        sku: string;
        unit_price_paise: number;
        quantity: number;
        line_total_paise: number;
        remaining_stock: number;
      }> = [];

      let hasDemoPricing = false;
      for (const reqItem of requestedItems) {
        const prod = await tx.get<{
          id: number;
          name: string;
          sku: string;
          selling_price_paise: number;
          stock_quantity: number;
          is_active: number | boolean;
          is_demo_pricing: number | boolean;
        }>('SELECT id, name, sku, selling_price_paise, stock_quantity, is_active, is_demo_pricing FROM products WHERE id = ?', [
          reqItem.product_id,
        ]);

        if (!prod || !prod.is_active) {
          throw new Error(`PRODUCT_UNAVAILABLE:${reqItem.product_id}`);
        }
        if (prod.stock_quantity < reqItem.quantity) {
          throw new Error(`INSUFFICIENT_STOCK:${prod.name}:${prod.stock_quantity}`);
        }
        if (prod.is_demo_pricing) {
          hasDemoPricing = true;
        }

        const lineTotal = prod.selling_price_paise * reqItem.quantity;
        subtotalPaise += lineTotal;
        const remainingStock = prod.stock_quantity - reqItem.quantity;
        lineItems.push({
          product_id: prod.id,
          product_name: prod.name,
          sku: prod.sku,
          unit_price_paise: prod.selling_price_paise,
          quantity: reqItem.quantity,
          line_total_paise: lineTotal,
          remaining_stock: remainingStock,
        });

        await tx.run(
          `UPDATE products
           SET stock_quantity = ?, sales_count = sales_count + ?, availability_status = ?, updated_at = CURRENT_TIMESTAMP
           WHERE id = ?`,
          [
            remainingStock,
            reqItem.quantity,
            remainingStock <= 0 ? 'out_of_stock' : 'in_stock',
            prod.id,
          ]
        );
      }

      let discountPaise = 0;
      let appliedCode = '';
      if (promoCode) {
        const promo = await tx.get<{ discount_code: string; discount_percent: number; min_order_paise: number }>(
          `SELECT discount_code, discount_percent, min_order_paise FROM promotions
           WHERE UPPER(discount_code) = ? AND is_active = ${activeFlag}`,
          [promoCode]
        );
        if (promo && subtotalPaise >= Number(promo.min_order_paise || 0)) {
          discountPaise = Math.round((subtotalPaise * promo.discount_percent) / 100);
          appliedCode = promo.discount_code;
        }
      }

      const shippingPaise = subtotalPaise >= freeThreshold ? 0 : flatShipping;
      const totalPaise = Math.max(0, subtotalPaise - discountPaise + shippingPaise);
      const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const orderNumber = `GK-${dateStr}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

      const addressSnapshot = JSON.stringify({
        full_name: customerName,
        mobile: deliveryMobile,
        line1,
        line2,
        landmark,
        city,
        state,
        pin_code: pinCode,
      });

      const orderInsert = await tx.run(
        `INSERT INTO orders (
          order_number, idempotency_key, user_id, customer_name, mobile, address_snapshot_json,
          order_notes, promo_code, subtotal_paise, discount_paise, shipping_paise, total_paise,
          payment_method, payment_status, order_status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', 'Pending')`,
        [
          orderNumber,
          idempotencyKey,
          customer.id,
          customerName,
          deliveryMobile,
          addressSnapshot,
          orderNotes,
          appliedCode,
          subtotalPaise,
          discountPaise,
          shippingPaise,
          totalPaise,
          paymentMethod,
        ]
      );
      const orderId = orderInsert.lastInsertRowid;

      for (const li of lineItems) {
        await tx.run(
          `INSERT INTO order_items (order_id, product_id, product_name, sku, unit_price_paise, quantity, line_total_paise)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [orderId, li.product_id, li.product_name, li.sku, li.unit_price_paise, li.quantity, li.line_total_paise]
        );
        await tx.run(
          'INSERT INTO inventory_logs (product_id, delta, reason, reference_order_id) VALUES (?, ?, ?, ?)',
          [li.product_id, -li.quantity, `Order ${orderNumber} reserved stock`, orderId]
        );
      }

      if (!directItem?.productId) {
        await tx.run('DELETE FROM cart_items WHERE user_id = ?', [customer.id]);
      }

      return { orderId, orderNumber, totalPaise, lineItems, hasDemoPricing };
    });

    // Save customer name if empty
    if (!customer.name && customerName) {
      await db.run('UPDATE users SET name = ? WHERE id = ?', [customerName, customer.id]);
    }

    // Create payment intent / order according to active provider
    const provider = getActivePaymentProvider();
    let paymentGatewayPayload: Record<string, unknown> = { mode: 'manual' };

    if (provider === 'razorpay') {
      const rzp = await createRazorpayOrder(createdResult.orderNumber, createdResult.totalPaise);
      await db.run(
        `INSERT INTO payments (order_id, provider, provider_order_id, amount_paise, status)
         VALUES (?, 'razorpay', ?, ?, 'Pending')`,
        [createdResult.orderId, rzp.providerOrderId, createdResult.totalPaise]
      );
      paymentGatewayPayload = {
        mode: 'razorpay',
        keyId: process.env.RAZORPAY_KEY_ID,
        providerOrderId: rzp.providerOrderId,
        amountPaise: rzp.amountPaise,
        currency: rzp.currency,
      };
    } else if (provider === 'cashfree') {
      const origin = process.env.APP_URL?.trim() || `${req.protocol}://${req.get('host')}`;
      const cf = await createCashfreeOrder({
        orderNumber: createdResult.orderNumber,
        amountPaise: createdResult.totalPaise,
        customerId: customer.id,
        customerName,
        customerMobile: deliveryMobile,
        returnUrl: `${origin}/?order=${createdResult.orderNumber}`,
      });
      await db.run(
        `INSERT INTO payments (order_id, provider, provider_order_id, amount_paise, status)
         VALUES (?, 'cashfree', ?, ?, 'Pending')`,
        [createdResult.orderId, cf.providerOrderId, createdResult.totalPaise]
      );
      paymentGatewayPayload = {
        mode: 'cashfree',
        providerOrderId: cf.providerOrderId,
        paymentSessionId: cf.paymentSessionId,
        env: process.env.CASHFREE_ENV || 'sandbox',
      };
    } else {
      const manual = await buildManualUpiPayload(createdResult.orderNumber, createdResult.totalPaise);
      await db.run(
        `INSERT INTO payments (order_id, provider, provider_order_id, amount_paise, status)
         VALUES (?, 'manual_upi', ?, ?, 'Pending')`,
        [createdResult.orderId, createdResult.orderNumber, createdResult.totalPaise]
      );
      paymentGatewayPayload = {
        mode: 'manual',
        ...manual,
      };
    }

    // Notifications for customer + admin + low-stock alerts
    await notifyCustomer({
      userId: customer.id,
      orderId: createdResult.orderId,
      mobile: customer.mobile,
      email: customer.email,
      category: 'order',
      title: `Order ${createdResult.orderNumber} placed`,
      message: `Your order of ₹${(createdResult.totalPaise / 100).toLocaleString('en-IN')} has been created. Payment status: Pending verification.`,
    });

    await notifyAdmins({
      orderId: createdResult.orderId,
      category: 'new_order',
      title: `New Order ${createdResult.orderNumber}`,
      message: `${customerName} (${deliveryMobile}) placed an order worth ₹${(createdResult.totalPaise / 100).toLocaleString('en-IN')}${
        createdResult.hasDemoPricing ? ' [Includes DEMO / SAMPLE PRICING items]' : ''
      }. Payment awaiting confirmation.`,
    });

    for (const li of createdResult.lineItems) {
      if (li.remaining_stock <= 5) {
        await notifyAdmins({
          category: li.remaining_stock === 0 ? 'out_of_stock' : 'low_stock',
          title: li.remaining_stock === 0 ? `Out of stock: ${li.product_name}` : `Low inventory: ${li.product_name}`,
          message: `SKU ${li.sku} now has ${li.remaining_stock} unit(s) remaining after order ${createdResult.orderNumber}.`,
        });
      }
    }

    res.status(201).json({
      orderNumber: createdResult.orderNumber,
      orderId: createdResult.orderId,
      totalPaise: createdResult.totalPaise,
      hasDemoPricing: createdResult.hasDemoPricing,
      payment: paymentGatewayPayload,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg === 'EMPTY_CART') {
      res.status(400).json({ error: 'Your shopping cart is empty.' });
      return;
    }
    if (msg.startsWith('INSUFFICIENT_STOCK:')) {
      const [, name, avail] = msg.split(':');
      res.status(400).json({ error: `Insufficient stock for ${name}. Available: ${avail}.` });
      return;
    }
    if (msg.startsWith('PRODUCT_UNAVAILABLE:')) {
      res.status(400).json({ error: 'One or more items in your cart are no longer available.' });
      return;
    }
    console.error('Checkout error:', err);
    res.status(500).json({ error: 'Unable to complete checkout right now.' });
  }
});

customerRouter.post('/orders/:orderNumber/verify-razorpay', requireCustomer, async (req: AuthenticatedRequest, res) => {
  try {
    const orderNumber = String(req.params.orderNumber || '').trim();
    const razorpayOrderId = String(req.body?.razorpay_order_id || '').trim();
    const razorpayPaymentId = String(req.body?.razorpay_payment_id || '').trim();
    const razorpaySignature = String(req.body?.razorpay_signature || '').trim();

    if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      res.status(400).json({ error: 'Missing Razorpay verification parameters.' });
      return;
    }

    const order = await db.get<{ id: number; user_id: number; total_paise: number; payment_status: string }>(
      'SELECT id, user_id, total_paise, payment_status FROM orders WHERE order_number = ? AND user_id = ?',
      [orderNumber, req.customer!.id]
    );
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (order.payment_status === 'Paid') {
      res.json({ ok: true, alreadyPaid: true });
      return;
    }

    const payment = await db.get<{ id: number; provider_order_id: string; amount_paise: number }>(
      'SELECT id, provider_order_id, amount_paise FROM payments WHERE order_id = ? ORDER BY id DESC',
      [order.id]
    );
    if (!payment || payment.provider_order_id !== razorpayOrderId || payment.amount_paise !== order.total_paise) {
      res.status(400).json({ error: 'Payment order mismatch.' });
      return;
    }

    if (!verifyRazorpayCheckoutSignature(razorpayOrderId, razorpayPaymentId, razorpaySignature)) {
      await db.run("UPDATE payments SET status = 'Failed', updated_at = CURRENT_TIMESTAMP WHERE id = ?", [payment.id]);
      res.status(400).json({ error: 'Invalid payment signature.' });
      return;
    }

    await db.transaction(async (tx) => {
      await tx.run(
        `UPDATE payments SET provider_payment_id = ?, status = 'Paid', signature_verified = ?, verified_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
        [razorpayPaymentId, isPostgres ? true : 1, payment.id]
      );
      await tx.run(
        `UPDATE orders SET payment_status = 'Paid', order_status = 'Confirmed', payment_verified_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
        [order.id]
      );
    });

    await notifyCustomer({
      userId: req.customer!.id,
      orderId: order.id,
      category: 'payment',
      title: `Payment verified for ${orderNumber}`,
      message: `Your payment (${razorpayPaymentId}) has been cryptographically verified and your order is confirmed.`,
    });
    await notifyAdmins({
      orderId: order.id,
      category: 'payment_received',
      title: `Payment Received · ${orderNumber}`,
      message: `Razorpay payment ${razorpayPaymentId} verified for ₹${(order.total_paise / 100).toLocaleString('en-IN')}.`,
    });

    res.json({ ok: true, paymentStatus: 'Paid', orderStatus: 'Confirmed' });
  } catch (err) {
    console.error('Razorpay verification error:', err);
    res.status(500).json({ error: 'Unable to verify payment.' });
  }
});

customerRouter.post('/orders/:orderNumber/manual-utr', requireCustomer, async (req: AuthenticatedRequest, res) => {
  try {
    const orderNumber = String(req.params.orderNumber || '').trim();
    const utr = String(req.body?.utr || '').trim().toUpperCase();
    if (!/^[A-Z0-9]{10,32}$/.test(utr)) {
      res.status(400).json({ error: 'Please enter a valid 10–32 character UPI Transaction Reference / UTR number.' });
      return;
    }

    const order = await db.get<{ id: number; user_id: number; total_paise: number; payment_status: string }>(
      'SELECT id, user_id, total_paise, payment_status FROM orders WHERE order_number = ? AND user_id = ?',
      [orderNumber, req.customer!.id]
    );
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (order.payment_status === 'Paid') {
      res.status(400).json({ error: 'This order is already marked as Paid.' });
      return;
    }

    // IMPORTANT: Manual UTR submission NEVER marks order as Paid! Status stays Pending until Admin verifies.
    await db.run(
      `UPDATE payments SET upi_utr_reference = ?, status = 'Pending', updated_at = CURRENT_TIMESTAMP WHERE order_id = ?`,
      [utr, order.id]
    );

    await notifyAdmins({
      orderId: order.id,
      category: 'pending_payment',
      title: `Manual UPI UTR submitted · ${orderNumber}`,
      message: `Customer submitted UTR ${utr} for ₹${(order.total_paise / 100).toLocaleString('en-IN')}. Independently verify bank credit before marking Paid.`,
    });

    res.json({
      ok: true,
      paymentStatus: 'Pending',
      message: 'UPI reference submitted. Our team will independently verify your transaction and confirm your order.',
    });
  } catch (err) {
    console.error('Manual UTR error:', err);
    res.status(500).json({ error: 'Unable to submit UPI reference.' });
  }
});

// --- Customer Orders & Notifications ---
customerRouter.get('/orders', requireCustomer, async (req: AuthenticatedRequest, res) => {
  const orders = await db.query(
    `SELECT o.*, p.provider as payment_provider, p.upi_utr_reference, p.provider_payment_id
     FROM orders o
     LEFT JOIN payments p ON p.order_id = o.id
     WHERE o.user_id = ?
     ORDER BY o.id DESC`,
    [req.customer!.id]
  );

  const ids = orders.map((o) => Number((o as Record<string, unknown>).id));
  const itemsByOrder = new Map<number, Array<Record<string, unknown>>>();
  if (ids.length > 0) {
    const placeholders = ids.map(() => '?').join(',');
    const orderItems = await db.query(`SELECT * FROM order_items WHERE order_id IN (${placeholders})`, ids);
    for (const oi of orderItems) {
      const oid = Number((oi as Record<string, unknown>).order_id);
      const list = itemsByOrder.get(oid) || [];
      list.push(oi);
      itemsByOrder.set(oid, list);
    }
  }

  res.json({
    orders: orders.map((o) => {
      let addr = {};
      try {
        addr = JSON.parse(String((o as Record<string, unknown>).address_snapshot_json || '{}'));
      } catch {
        addr = {};
      }
      return {
        ...o,
        address: addr,
        items: itemsByOrder.get(Number((o as Record<string, unknown>).id)) || [],
      };
    }),
  });
});

customerRouter.post('/products/:id/reviews', requireCustomer, async (req: AuthenticatedRequest, res) => {
  try {
    const productId = Number(req.params.id);
    const rating = Math.min(5, Math.max(1, Math.round(Number(req.body?.rating || 5))));
    const title = String(req.body?.title || '').trim().slice(0, 120);
    const comment = String(req.body?.comment || '').trim().slice(0, 1500);
    if (!title || !comment) {
      res.status(400).json({ error: 'Please include both a review headline and your comments.' });
      return;
    }

    const purchased = await db.get(
      `SELECT oi.id FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       WHERE o.user_id = ? AND oi.product_id = ? AND o.payment_status = 'Paid'`,
      [req.customer!.id, productId]
    );

    const existing = await db.get('SELECT id FROM reviews WHERE product_id = ? AND user_id = ?', [
      productId,
      req.customer!.id,
    ]);
    const customerName = req.customer!.name || `Customer ${req.customer!.mobile.slice(-4)}`;
    const verifiedVal = isPostgres ? Boolean(purchased) : purchased ? 1 : 0;

    if (existing) {
      await db.run(
        'UPDATE reviews SET rating = ?, title = ?, comment = ?, is_verified_purchase = ?, customer_name = ? WHERE id = ?',
        [rating, title, comment, verifiedVal, customerName, (existing as { id: number }).id]
      );
    } else {
      await db.run(
        'INSERT INTO reviews (product_id, user_id, customer_name, rating, title, comment, is_verified_purchase) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [productId, req.customer!.id, customerName, rating, title, comment, verifiedVal]
      );
    }

    res.status(201).json({ ok: true });
  } catch (err) {
    console.error('Review submit error:', err);
    res.status(500).json({ error: 'Unable to submit review.' });
  }
});

customerRouter.get('/notifications', requireCustomer, async (req: AuthenticatedRequest, res) => {
  const rows = await db.query(
    `SELECT * FROM notifications WHERE recipient_type = 'customer' AND user_id = ? ORDER BY id DESC LIMIT 40`,
    [req.customer!.id]
  );
  res.json({
    notifications: rows.map((n) => ({ ...n, is_read: Boolean((n as Record<string, unknown>).is_read) })),
  });
});

customerRouter.post('/notifications/read-all', requireCustomer, async (req: AuthenticatedRequest, res) => {
  await db.run(
    `UPDATE notifications SET is_read = ? WHERE recipient_type = 'customer' AND user_id = ?`,
    [isPostgres ? true : 1, req.customer!.id]
  );
  res.json({ ok: true });
});
