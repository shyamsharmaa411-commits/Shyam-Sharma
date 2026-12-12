import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { createLocalJWKSet, importX509, jwtVerify } from 'jose';
import { db } from './db.ts';

const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  return process.env.SESSION_SECRET?.trim() || EPHEMERAL_SECRET;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hexHash] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hexHash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

interface SessionPayload {
  sub: number;
  role: 'customer' | 'admin';
  adminRole?: string;
  mobile?: string;
  exp: number;
}

export function signSessionToken(payload: Omit<SessionPayload, 'exp'>, ttlSeconds = 60 * 60 * 24 * 7): string {
  const fullPayload: SessionPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [encoded, sig] = parts;
    const expectedSig = crypto.createHmac('sha256', getSessionSecret()).update(encoded).digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const decoded = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!decoded.exp || decoded.exp < Math.floor(Date.now() / 1000)) return null;
    return decoded;
  } catch {
    return null;
  }
}

export function setAuthCookie(res: Response, req: Request, cookieName: string, token: string, maxAgeMs: number): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const parts = [
    `${cookieName}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${Math.floor(maxAgeMs / 1000)}`,
  ];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.append('Set-Cookie', parts.join('; '));
}

export function clearAuthCookie(res: Response, req: Request, cookieName: string): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const parts = [`${cookieName}=`, 'Path=/', 'HttpOnly', 'Max-Age=0'];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.append('Set-Cookie', parts.join('; '));
}

// --- Firebase ID Token Verification (zero IAM needed) ---
let cachedCerts: Record<string, string> = {};
let certsExpiresAt = 0;

async function getGoogleCerts(): Promise<Record<string, string>> {
  if (Date.now() < certsExpiresAt && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }
  const resp = await fetch('https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com');
  if (!resp.ok) {
    throw new Error('Failed to fetch Firebase public certificates');
  }
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  cachedCerts = (await resp.json()) as Record<string, string>;
  certsExpiresAt = Date.now() + maxAgeSec * 1000;
  return cachedCerts;
}

export function getFirebaseProjectId(): string {
  return (
    process.env.FIREBASE_PROJECT_ID?.trim() ||
    process.env.VITE_FIREBASE_PROJECT_ID?.trim() ||
    ''
  );
}

export function isFirebaseAuthConfigured(): boolean {
  return Boolean(
    getFirebaseProjectId() &&
    process.env.VITE_FIREBASE_API_KEY?.trim() &&
    process.env.VITE_FIREBASE_AUTH_DOMAIN?.trim()
  );
}

export interface VerifiedFirebasePhoneUser {
  uid: string;
  phoneNumber: string;
}

export async function verifyFirebasePhoneIdToken(idToken: string): Promise<VerifiedFirebasePhoneUser> {
  const projectId = getFirebaseProjectId();
  if (!projectId) {
    throw new Error('Firebase project ID is not configured on the server.');
  }
  const certs = await getGoogleCerts();
  const [headerB64] = idToken.split('.');
  if (!headerB64) throw new Error('Malformed Firebase token');
  const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as { kid?: string; alg?: string };
  const certPem = header.kid ? certs[header.kid] : undefined;

  let payload: Record<string, unknown>;
  if (certPem) {
    const key = await importX509(certPem, 'RS256');
    const verified = await jwtVerify(idToken, key, {
      issuer: `https://securetoken.google.com/${projectId}`,
      audience: projectId,
    });
    payload = verified.payload as Record<string, unknown>;
  } else {
    // Fallback check against Google JWK endpoint
    const jwksResp = await fetch('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com');
    const jwks = (await jwksResp.json()) as { keys: Array<Record<string, unknown>> };
    const localJwks = createLocalJWKSet({ keys: jwks.keys as never[] });
    const verified = await jwtVerify(idToken, localJwks, {
      issuer: `https://securetoken.google.com/${projectId}`,
      audience: projectId,
    });
    payload = verified.payload as Record<string, unknown>;
  }

  const uid = String(payload.sub || '');
  const phoneNumber = String(payload.phone_number || '');
  if (!uid || !phoneNumber) {
    throw new Error('Verified Firebase token does not contain a verified phone number.');
  }
  return { uid, phoneNumber };
}

// --- Development Test OTP Store (only active when Firebase client config is unset and NODE_ENV !== 'production') ---
interface DevOtpRecord {
  code: string;
  expiresAt: number;
  lastSentAt: number;
  attempts: number;
}
const devOtpStore = new Map<string, DevOtpRecord>();

export function isDevOtpModeEnabled(): boolean {
  return !isFirebaseAuthConfigured() && process.env.NODE_ENV !== 'production';
}

export function normalizeIndianMobile(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10 && /^[6-9]\d{9}$/.test(digits)) {
    return `+91${digits}`;
  }
  if (digits.length === 12 && digits.startsWith('91') && /^[6-9]\d{9}$/.test(digits.slice(2))) {
    return `+${digits}`;
  }
  return null;
}

export function requestDevTestOtp(mobileE164: string): { cooldownRemaining: number; devPreviewCode?: string } {
  const now = Date.now();
  const existing = devOtpStore.get(mobileE164);
  if (existing && now - existing.lastSentAt < 30_000) {
    return { cooldownRemaining: Math.ceil((30_000 - (now - existing.lastSentAt)) / 1000) };
  }
  const code = String(crypto.randomInt(100000, 999999));
  devOtpStore.set(mobileE164, {
    code,
    expiresAt: now + 5 * 60_000,
    lastSentAt: now,
    attempts: 0,
  });
  return { cooldownRemaining: 0, devPreviewCode: code };
}

export function verifyDevTestOtp(mobileE164: string, code: string): boolean {
  const rec = devOtpStore.get(mobileE164);
  if (!rec) return false;
  if (Date.now() > rec.expiresAt) {
    devOtpStore.delete(mobileE164);
    return false;
  }
  rec.attempts += 1;
  if (rec.attempts > 5) {
    devOtpStore.delete(mobileE164);
    return false;
  }
  const a = Buffer.from(rec.code);
  const b = Buffer.from(code.trim());
  if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
    devOtpStore.delete(mobileE164);
    return true;
  }
  return false;
}

// --- Rate Limiter ---
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(keyPrefix: string, maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${keyPrefix}:${ip}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || now > bucket.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    bucket.count += 1;
    if (bucket.count > maxRequests) {
      res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
      return;
    }
    next();
  };
}

// --- CSRF Protection for Cookie-Authenticated Mutations ---
export function csrfGuard(req: Request, res: Response, next: NextFunction): void {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    next();
    return;
  }
  // Webhooks from payment providers have signature verification instead of browser CSRF headers
  if (req.path.startsWith('/api/webhooks/')) {
    next();
    return;
  }
  const xRequestedWith = req.headers['x-requested-with'];
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ') || xRequestedWith === 'GadgetKart') {
    next();
    return;
  }
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] || req.headers.host || '').toString().split(',')[0].trim();
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) {
        next();
        return;
      }
    } catch {
      // fall through
    }
  }
  res.status(403).json({ error: 'CSRF validation failed.' });
}

// --- Request Auth Context Middleware ---
export interface AuthenticatedRequest extends Request {
  customer?: {
    id: number;
    mobile: string;
    name: string;
    email: string;
  };
  admin?: {
    id: number;
    email: string;
    name: string;
    role: string;
  };
}

function extractToken(req: Request, cookieName: string, bearerPrefix?: string): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    const raw = authHeader.slice(7).trim();
    if (!bearerPrefix || raw.startsWith(bearerPrefix)) {
      return bearerPrefix ? raw.slice(bearerPrefix.length) : raw;
    }
  }
  const cookieVal = req.cookies?.[cookieName];
  return typeof cookieVal === 'string' && cookieVal.length > 0 ? cookieVal : null;
}

export async function attachOptionalCustomer(req: AuthenticatedRequest, _res: Response, next: NextFunction): Promise<void> {
  const token = extractToken(req, 'gk_customer_session', 'cust_');
  if (token) {
    const payload = verifySessionToken(token);
    if (payload && payload.role === 'customer') {
      const user = await db.get<{ id: number; mobile: string; name: string; email: string; is_disabled: number | boolean }>(
        'SELECT id, mobile, name, email, is_disabled FROM users WHERE id = ?',
        [payload.sub]
      );
      if (user && !user.is_disabled) {
        req.customer = {
          id: user.id,
          mobile: user.mobile,
          name: user.name,
          email: user.email,
        };
      }
    }
  }
  next();
}

export async function requireCustomer(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
  await attachOptionalCustomer(req, res, () => {
    if (!req.customer) {
      res.status(401).json({ error: 'Please sign in with your mobile number to continue.' });
      return;
    }
    next();
  });
}

export async function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
  const token = extractToken(req, 'gk_admin_session', 'adm_');
  if (!token) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  const payload = verifySessionToken(token);
  if (!payload || payload.role !== 'admin') {
    res.status(401).json({ error: 'Invalid or expired admin session.' });
    return;
  }
  const admin = await db.get<{ id: number; email: string; name: string; role: string; is_active: number | boolean }>(
    'SELECT id, email, name, role, is_active FROM admins WHERE id = ?',
    [payload.sub]
  );
  if (!admin || !admin.is_active) {
    res.status(403).json({ error: 'Admin account is inactive or unauthorized.' });
    return;
  }
  req.admin = {
    id: admin.id,
    email: admin.email,
    name: admin.name,
    role: admin.role,
  };
  next();
}

export function isSafeUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('/') || trimmed.startsWith('#')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}
