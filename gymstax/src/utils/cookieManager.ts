/**
 * Cookie and Session Management for GymStax
 * Provides secure, safe, non-sensitive cookie handling with SameSite, Path, and Secure attributes.
 * Never stores passwords, payment credentials, or secrets in cookies.
 */

export interface CookieOptions {
  maxAgeSeconds?: number;
  path?: string;
  sameSite?: 'lax' | 'strict' | 'none';
  secure?: boolean;
}

const SESSION_COOKIE_NAME = 'gymstax_sess_state';
const SESSION_EXPIRY_COOKIE_NAME = 'gymstax_sess_exp';

/**
 * Safely sets a cookie with security attributes.
 */
export function setCookie(name: string, value: string, options: CookieOptions = {}): void {
  if (typeof document === 'undefined') return;

  try {
    const isHttps = typeof window !== 'undefined' && window.location.protocol === 'https:';
    const path = options.path || '/';
    const sameSite = options.sameSite || 'lax';
    const secure = options.secure ?? isHttps;

    let cookieStr = `${encodeURIComponent(name)}=${encodeURIComponent(value)}; path=${path}; SameSite=${sameSite}`;

    if (options.maxAgeSeconds !== undefined) {
      cookieStr += `; max-age=${Math.max(0, Math.floor(options.maxAgeSeconds))}`;
    }

    if (secure) {
      cookieStr += '; Secure';
    }

    document.cookie = cookieStr;
  } catch (err) {
    console.warn('[CookieManager] Failed to set cookie:', err);
  }
}

/**
 * Safely retrieves a cookie value.
 */
export function getCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;

  try {
    const encodedName = encodeURIComponent(name);
    const cookies = document.cookie.split(';');

    for (let i = 0; i < cookies.length; i++) {
      const trimmed = cookies[i].trim();
      if (trimmed.startsWith(`${encodedName}=`)) {
        const val = trimmed.substring(encodedName.length + 1);
        return decodeURIComponent(val);
      }
    }
  } catch (err) {
    console.warn('[CookieManager] Failed to read cookie:', err);
  }
  return null;
}

/**
 * Removes a cookie by expiring it immediately.
 */
export function removeCookie(name: string, path: string = '/'): void {
  if (typeof document === 'undefined') return;

  try {
    const isHttps = typeof window !== 'undefined' && window.location.protocol === 'https:';
    let cookieStr = `${encodeURIComponent(name)}=; path=${path}; max-age=-1; SameSite=lax`;
    if (isHttps) {
      cookieStr += '; Secure';
    }
    document.cookie = cookieStr;
  } catch (err) {
    console.warn('[CookieManager] Failed to delete cookie:', err);
  }
}

/**
 * Writes non-sensitive session metadata cookies to synchronize state.
 * Never stores passwords or tokens.
 */
export function setAuthSessionCookies(userId: string, expiresAtUnixSec?: number): void {
  const maxAge = expiresAtUnixSec ? Math.max(0, expiresAtUnixSec - Math.floor(Date.now() / 1000)) : 7 * 24 * 3600;

  // Session presence flag with safe non-sensitive userId hash/id
  setCookie(SESSION_COOKIE_NAME, userId, { maxAgeSeconds: maxAge });

  if (expiresAtUnixSec) {
    setCookie(SESSION_EXPIRY_COOKIE_NAME, String(expiresAtUnixSec), { maxAgeSeconds: maxAge });
  }
}

/**
 * Reads session state from cookies and checks whether it has expired.
 */
export function getAuthSessionCookieStatus(): {
  isAuthenticated: boolean;
  isExpired: boolean;
  userId: string | null;
} {
  const userId = getCookie(SESSION_COOKIE_NAME);
  const expStr = getCookie(SESSION_EXPIRY_COOKIE_NAME);

  if (!userId) {
    return { isAuthenticated: false, isExpired: false, userId: null };
  }

  if (expStr) {
    const expUnix = parseInt(expStr, 10);
    const nowUnix = Math.floor(Date.now() / 1000);
    if (!isNaN(expUnix) && nowUnix >= expUnix) {
      return { isAuthenticated: false, isExpired: true, userId };
    }
  }

  return { isAuthenticated: true, isExpired: false, userId };
}

/**
 * Clears all authentication and session tracking cookies.
 */
export function clearAuthSessionCookies(): void {
  removeCookie(SESSION_COOKIE_NAME);
  removeCookie(SESSION_EXPIRY_COOKIE_NAME);
}
