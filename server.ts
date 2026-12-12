import 'dotenv/config';
import cookieParser from 'cookie-parser';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { csrfGuard } from './server/auth.ts';
import { db, isPostgres } from './server/db.ts';
import { runMigrations } from './server/migrations.ts';
import { notifyAdmins, notifyCustomer } from './server/notifications.ts';
import { verifyCashfreeWebhookSignature, verifyRazorpayWebhookSignature } from './server/payments.ts';
import { adminRouter } from './server/routes/admin.ts';
import { customerRouter } from './server/routes/customer.ts';
import { publicRouter } from './server/routes/public.ts';
import { UPLOADS_ROOT } from './server/uploads.ts';

async function startServer() {
  await runMigrations();

  const app = express();
  app.set('trust proxy', true);

  // Payment webhooks require raw body for HMAC signature verification
  app.post('/api/webhooks/razorpay', express.raw({ type: 'application/json' }), async (req, res) => {
    try {
      const signature = String(req.headers['x-razorpay-signature'] || '');
      const rawBody = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : JSON.stringify(req.body);
      if (!verifyRazorpayWebhookSignature(rawBody, signature)) {
        res.status(401).json({ error: 'Invalid webhook signature' });
        return;
      }
      const event = JSON.parse(rawBody) as {
        event?: string;
        payload?: { payment?: { entity?: { id: string; order_id: string; amount: number; status: string } } };
      };
      const entity = event.payload?.payment?.entity;
      if (event.event === 'payment.captured' && entity) {
        const payment = await db.get<{ id: number; order_id: number; amount_paise: number; status: string }>(
          'SELECT id, order_id, amount_paise, status FROM payments WHERE provider_order_id = ?',
          [entity.order_id]
        );
        if (payment && payment.status !== 'Paid' && payment.amount_paise === entity.amount) {
          await db.transaction(async (tx) => {
            await tx.run(
              'UPDATE payments SET provider_payment_id = ?, status = \'Paid\', signature_verified = ?, raw_payload_json = ?, verified_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
              [entity.id, isPostgres ? true : 1, rawBody, payment.id]
            );
            await tx.run(
              "UPDATE orders SET payment_status = 'Paid', order_status = CASE WHEN order_status = 'Pending' THEN 'Confirmed' ELSE order_status END, payment_verified_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
              [payment.order_id]
            );
          });
          const order = await db.get<{ user_id: number; order_number: string }>(
            'SELECT user_id, order_number FROM orders WHERE id = ?',
            [payment.order_id]
          );
          if (order) {
            await notifyCustomer({
              userId: order.user_id,
              orderId: payment.order_id,
              category: 'payment',
              title: `Payment verified for ${order.order_number}`,
              message: 'Your payment has been confirmed via payment gateway webhook.',
            });
            await notifyAdmins({
              orderId: payment.order_id,
              category: 'payment_received',
              title: `Webhook Payment Captured · ${order.order_number}`,
              message: `Payment ${entity.id} captured and verified.`,
            });
          }
        }
      }
      res.json({ received: true });
    } catch (err) {
      console.error('Razorpay webhook error:', err);
      res.status(500).json({ error: 'Webhook processing failed' });
    }
  });

  app.post('/api/webhooks/cashfree', express.raw({ type: 'application/json' }), async (req, res) => {
    try {
      const signature = String(req.headers['x-webhook-signature'] || '');
      const timestamp = String(req.headers['x-webhook-timestamp'] || '');
      const rawBody = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : JSON.stringify(req.body);
      if (!verifyCashfreeWebhookSignature(timestamp, rawBody, signature)) {
        res.status(401).json({ error: 'Invalid Cashfree webhook signature' });
        return;
      }
      const event = JSON.parse(rawBody) as {
        type?: string;
        data?: { order?: { order_id: string; order_amount: number }; payment?: { cf_payment_id: string; payment_status: string } };
      };
      const cfOrderId = event.data?.order?.order_id;
      const cfPayment = event.data?.payment;
      if (event.type === 'PAYMENT_SUCCESS_WEBHOOK' && cfOrderId && cfPayment?.payment_status === 'SUCCESS') {
        const payment = await db.get<{ id: number; order_id: number; amount_paise: number; status: string }>(
          'SELECT id, order_id, amount_paise, status FROM payments WHERE provider_order_id = ?',
          [cfOrderId]
        );
        const expectedPaise = Math.round(Number(event.data?.order?.order_amount || 0) * 100);
        if (payment && payment.status !== 'Paid' && payment.amount_paise === expectedPaise) {
          await db.transaction(async (tx) => {
            await tx.run(
              'UPDATE payments SET provider_payment_id = ?, status = \'Paid\', signature_verified = ?, raw_payload_json = ?, verified_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
              [String(cfPayment.cf_payment_id), isPostgres ? true : 1, rawBody, payment.id]
            );
            await tx.run(
              "UPDATE orders SET payment_status = 'Paid', order_status = CASE WHEN order_status = 'Pending' THEN 'Confirmed' ELSE order_status END, payment_verified_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
              [payment.order_id]
            );
          });
        }
      }
      res.json({ received: true });
    } catch (err) {
      console.error('Cashfree webhook error:', err);
      res.status(500).json({ error: 'Webhook processing failed' });
    }
  });

  app.use(express.json({ limit: '10mb' }));
  app.use(cookieParser());
  app.use('/api', csrfGuard);

  // Serve validated uploaded images securely
  app.use('/uploads', express.static(UPLOADS_ROOT, { maxAge: '7d', dotfiles: 'deny' }));

  app.use('/api', publicRouter);
  app.use('/api', customerRouter);
  app.use('/api/admin', adminRouter);

  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(process.cwd(), 'dist');

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`GadgetKart server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start GadgetKart server:', err);
  process.exit(1);
});
