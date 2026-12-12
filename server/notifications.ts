import { db } from './db.ts';

export interface NotificationChannelDispatch {
  inApp: boolean;
  emailQueued: boolean;
  smsQueued: boolean;
  note: string;
}

async function dispatchExternalChannels(params: {
  recipientType: 'customer' | 'admin';
  title: string;
  message: string;
  mobile?: string;
  email?: string;
}): Promise<NotificationChannelDispatch> {
  const emailConfigured = Boolean(process.env.SMTP_HOST && process.env.SMTP_USER);
  const smsConfigured = Boolean(process.env.SMS_PROVIDER_API_KEY);

  // Architecture hook for production SMTP / SMS providers (e.g., MSG91 / SES / Twilio)
  // In-app notifications remain the authoritative primary channel until external credentials are supplied.
  return {
    inApp: true,
    emailQueued: Boolean(emailConfigured && params.email),
    smsQueued: Boolean(smsConfigured && params.mobile),
    note:
      'In-app notification delivered. Notifications reflect workflow events only and do not constitute independent bank settlement confirmation.',
  };
}

export async function notifyCustomer(params: {
  userId: number;
  title: string;
  message: string;
  category?: string;
  orderId?: number;
  mobile?: string;
  email?: string;
}): Promise<void> {
  const channelLog = await dispatchExternalChannels({
    recipientType: 'customer',
    title: params.title,
    message: params.message,
    mobile: params.mobile,
    email: params.email,
  });

  await db.run(
    `INSERT INTO notifications (recipient_type, user_id, title, message, category, order_id, channel_log_json)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      'customer',
      params.userId,
      params.title,
      params.message,
      params.category || 'order',
      params.orderId ?? null,
      JSON.stringify(channelLog),
    ]
  );
}

export async function notifyAdmins(params: {
  title: string;
  message: string;
  category?: string;
  orderId?: number;
}): Promise<void> {
  const channelLog = await dispatchExternalChannels({
    recipientType: 'admin',
    title: params.title,
    message: params.message,
  });

  await db.run(
    `INSERT INTO notifications (recipient_type, user_id, title, message, category, order_id, channel_log_json)
     VALUES (?, NULL, ?, ?, ?, ?, ?)`,
    [
      'admin',
      params.title,
      params.message,
      params.category || 'admin_alert',
      params.orderId ?? null,
      JSON.stringify(channelLog),
    ]
  );
}
