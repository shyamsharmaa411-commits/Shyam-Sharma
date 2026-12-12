import crypto from 'crypto';
import { db } from './db.ts';

export type PaymentProviderMode = 'razorpay' | 'cashfree' | 'manual';

export function getActivePaymentProvider(): PaymentProviderMode {
  const configured = (process.env.PAYMENT_PROVIDER || 'manual').trim().toLowerCase();
  if (configured === 'razorpay' && process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET) {
    return 'razorpay';
  }
  if (configured === 'cashfree' && process.env.CASHFREE_APP_ID && process.env.CASHFREE_SECRET_KEY) {
    return 'cashfree';
  }
  return 'manual';
}

export function getPublicPaymentConfig() {
  const provider = getActivePaymentProvider();
  return {
    provider,
    razorpayKeyId: provider === 'razorpay' ? process.env.RAZORPAY_KEY_ID : null,
    cashfreeEnv: provider === 'cashfree' ? (process.env.CASHFREE_ENV || 'sandbox') : null,
    manualUpiId: process.env.MANUAL_UPI_ID?.trim() || 'gadgetkart@upi',
    manualMerchantName: process.env.MANUAL_UPI_MERCHANT_NAME?.trim() || 'GadgetKart Electronics',
    supportedMethods:
      provider === 'razorpay'
        ? ['UPI', 'UPI QR', 'UPI Intent', 'Debit Card', 'Credit Card', 'Net Banking']
        : provider === 'cashfree'
          ? ['UPI', 'UPI QR', 'UPI Intent', 'Debit Card', 'Credit Card', 'Net Banking']
          : ['Manual UPI QR / Intent (Admin Verification Required)'],
  };
}

export async function createRazorpayOrder(orderNumber: string, amountPaise: number): Promise<{
  providerOrderId: string;
  amountPaise: number;
  currency: string;
}> {
  const keyId = process.env.RAZORPAY_KEY_ID || '';
  const keySecret = process.env.RAZORPAY_KEY_SECRET || '';
  const auth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');

  const resp = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: amountPaise,
      currency: 'INR',
      receipt: orderNumber,
      notes: { order_number: orderNumber },
    }),
  });

  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(`Razorpay order creation failed: ${text}`);
  }
  const data = (await resp.json()) as { id: string; amount: number; currency: string };
  return {
    providerOrderId: data.id,
    amountPaise: data.amount,
    currency: data.currency,
  };
}

export function verifyRazorpayCheckoutSignature(
  razorpayOrderId: string,
  razorpayPaymentId: string,
  razorpaySignature: string
): boolean {
  const secret = process.env.RAZORPAY_KEY_SECRET || '';
  if (!secret) return false;
  const payload = `${razorpayOrderId}|${razorpayPaymentId}`;
  const expected = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(razorpaySignature);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function verifyRazorpayWebhookSignature(rawBody: string, signature: string): boolean {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET || '';
  if (!secret || !signature) return false;
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function createCashfreeOrder(params: {
  orderNumber: string;
  amountPaise: number;
  customerId: number;
  customerName: string;
  customerMobile: string;
  returnUrl: string;
}): Promise<{ providerOrderId: string; paymentSessionId: string }> {
  const appId = process.env.CASHFREE_APP_ID || '';
  const secret = process.env.CASHFREE_SECRET_KEY || '';
  const baseUrl =
    (process.env.CASHFREE_ENV || 'sandbox') === 'production'
      ? 'https://api.cashfree.com/pg'
      : 'https://sandbox.cashfree.com/pg';

  const resp = await fetch(`${baseUrl}/orders`, {
    method: 'POST',
    headers: {
      'x-client-id': appId,
      'x-client-secret': secret,
      'x-api-version': '2023-08-01',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      order_id: params.orderNumber,
      order_amount: Number((params.amountPaise / 100).toFixed(2)),
      order_currency: 'INR',
      customer_details: {
        customer_id: `cust_${params.customerId}`,
        customer_name: params.customerName,
        customer_phone: params.customerMobile.replace(/^\+91/, ''),
      },
      order_meta: {
        return_url: params.returnUrl,
      },
    }),
  });

  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(`Cashfree order creation failed: ${text}`);
  }
  const data = (await resp.json()) as { cf_order_id?: string; order_id: string; payment_session_id: string };
  return {
    providerOrderId: data.order_id,
    paymentSessionId: data.payment_session_id,
  };
}

export function verifyCashfreeWebhookSignature(timestamp: string, rawBody: string, signature: string): boolean {
  const secret = process.env.CASHFREE_WEBHOOK_SECRET || '';
  if (!secret || !timestamp || !signature) return false;
  const expected = crypto.createHmac('sha256', secret).update(`${timestamp}${rawBody}`).digest('base64');
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function buildManualUpiPayload(orderNumber: string, amountPaise: number): Promise<{
  upiId: string;
  merchantName: string;
  upiIntentUri: string;
  amountInr: string;
}> {
  const upiIdSetting = await db.get<{ setting_value: string }>(
    'SELECT setting_value FROM site_settings WHERE setting_key = ?',
    ['manual_upi_id']
  );
  const merchantSetting = await db.get<{ setting_value: string }>(
    'SELECT setting_value FROM site_settings WHERE setting_key = ?',
    ['site_name']
  );

  const upiId = process.env.MANUAL_UPI_ID?.trim() || upiIdSetting?.setting_value?.trim() || 'gadgetkart@upi';
  const merchantName =
    process.env.MANUAL_UPI_MERCHANT_NAME?.trim() || merchantSetting?.setting_value?.trim() || 'GadgetKart Electronics';
  const amountInr = (amountPaise / 100).toFixed(2);
  const upiIntentUri = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(merchantName)}&tr=${encodeURIComponent(orderNumber)}&tn=${encodeURIComponent(`Order ${orderNumber}`)}&am=${amountInr}&cu=INR`;

  return {
    upiId,
    merchantName,
    upiIntentUri,
    amountInr,
  };
}
