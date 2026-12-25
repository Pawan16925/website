/**
 * Input validation and sanitization helpers for GymStax.
 * Protects against XSS URI schemes, CSV formula injection (CWE-1236),
 * control characters, and unbounded numeric inputs.
 */

const CONTROL_CHARS_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const CSV_FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

export function sanitizeText(value: string | undefined | null, maxLength: number = 500): string {
  if (!value) return '';
  return value.replace(CONTROL_CHARS_RE, '').trim().slice(0, maxLength);
}

export function sanitizeSafeUrl(rawUrl: string | undefined | null): string {
  if (!rawUrl) return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    const isHttps = parsed.protocol === 'https:';
    const isLocalHttp =
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
    return isHttps || isLocalHttp ? parsed.toString() : '';
  } catch {
    return '';
  }
}

export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '""';
  let str = String(value).replace(CONTROL_CHARS_RE, '');
  // Neutralize Excel/Sheets formula injection (=, +, -, @, tab, CR)
  if (CSV_FORMULA_PREFIX_RE.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function isValidPhone(phone: string): boolean {
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 15;
}

export function parseBoundedNumber(
  raw: string | number | undefined,
  min: number,
  max: number,
  fallback: number
): number {
  const num = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}
