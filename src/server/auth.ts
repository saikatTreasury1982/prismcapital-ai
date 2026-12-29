import { createHmac, timingSafeEqual } from 'node:crypto';

export const SESSION_COOKIE = 'prism_session';
export const SESSION_DAYS = 30;

const sign = (text: string, key: string) => createHmac('sha256', key).update(text).digest('hex');
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/**
 * password: this app asks for APP_PASSWORD. open: running locally, or Vercel's own login is in front.
 * closed: neither is set up, so nothing is shown.
 */
export function accessMode(): 'password' | 'open' | 'closed' {
  if (process.env.APP_PASSWORD) return 'password';
  if (process.env.VERCEL_LOGIN_ONLY === 'yes' || process.env.NODE_ENV === 'development') return 'open';
  return 'closed';
}

export function passwordMatches(given: string): boolean {
  const password = process.env.APP_PASSWORD;
  return !!password && same(sign(given, 'compare'), sign(password, 'compare'));
}

export function newSession(now = Date.now()): string {
  const expires = String(now + SESSION_DAYS * 86_400_000);
  return `${expires}.${sign(expires, process.env.APP_PASSWORD!)}`;
}

export function sessionValid(value: string | undefined, now = Date.now()): boolean {
  const password = process.env.APP_PASSWORD;
  if (!password || !value) return false;
  const [expires, signature = ''] = value.split('.');
  return Number(expires) > now && same(signature, sign(expires, password));
}
