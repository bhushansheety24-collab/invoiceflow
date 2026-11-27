const COOKIE_NAME = 'invoiceflow_session';
const SESSION_TTL_SECONDS = 8 * 60 * 60;
const encoder = new TextEncoder();

function secret(): string {
  const value = (process.env.SESSION_SECRET ?? '').trim();
  if (value.length < 32) {
    throw new Error('SESSION_SECRET must be at least 32 characters.');
  }
  return value;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', encoder.encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function sign(value: string): Promise<string> {
  const key = await globalThis.crypto.subtle.importKey(
    'raw',
    encoder.encode(secret()),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  return toBase64Url(new Uint8Array(await globalThis.crypto.subtle.sign('HMAC', key, encoder.encode(value))));
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let i = 0; i < a.length; i += 1) difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return difference === 0;
}

export async function createSessionToken(): Promise<string> {
  const expiresAt = Date.now() + SESSION_TTL_SECONDS * 1000;
  const value = String(expiresAt);
  return `${value}.${await sign(value)}`;
}

export async function verifySessionToken(token: string | null | undefined): Promise<boolean> {
  if (!token) return false;
  const [expiresAt, signature, extra] = token.split('.');
  if (extra || !/^\d+$/.test(expiresAt ?? '') || !signature) return false;
  if (Number(expiresAt) <= Date.now()) return false;
  return safeEqual(signature, await sign(expiresAt));
}

export async function verifyDashboardPassword(password: string): Promise<boolean> {
  const configured = (process.env.DASHBOARD_PASSWORD_HASH ?? process.env.DASHBOARD_PASSWORD ?? '').trim();
  if (!configured) return false;
  // Accept either a SHA-256 hex hash or, for local development only, the password itself.
  if (/^[a-f0-9]{64}$/i.test(configured)) {
    return safeEqual(await sha256Hex(password), configured.toLowerCase());
  }
  return safeEqual(password, configured);
}

export function readSessionCookie(cookieHeader: string | null | undefined): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name === COOKIE_NAME) return decodeURIComponent(rest.join('='));
  }
  return null;
}

export function sessionCookie(token: string): string {
  const secure = process.env.VERCEL === '1' || process.env.COOKIE_SECURE === 'true' ? '; Secure' : '';
  return `${COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_TTL_SECONDS}${secure}`;
}

export function clearedSessionCookie(): string {
  const secure = process.env.VERCEL === '1' || process.env.COOKIE_SECURE === 'true' ? '; Secure' : '';
  return `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
}

export { COOKIE_NAME };
