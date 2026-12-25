import { format, parseISO, differenceInDays, addMonths, addDays, isValid } from 'date-fns';

export function getTodayDateString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export const TODAY_ISO = getTodayDateString();

export function getTodayDisplayDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${day}/${month}/${year}`;
}

export function formatDisplayDate(dateStr?: string): string {
  if (!dateStr) return 'N/A';
  try {
    // If exact YYYY-MM-DD string, format directly without timezone shifts
    if (typeof dateStr === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      const [year, month, day] = dateStr.split('-');
      return `${day}/${month}/${year}`;
    }
    // If already in DD/MM/YYYY format, return directly
    if (typeof dateStr === 'string' && /^\d{2}\/\d{2}\/\d{4}$/.test(dateStr)) {
      return dateStr;
    }
    // If full ISO timestamp (e.g. 2026-11-01T15:30:00Z)
    if (typeof dateStr === 'string' && dateStr.includes('T')) {
      const datePart = dateStr.split('T')[0];
      if (/^\d{4}-\d{2}-\d{2}$/.test(datePart)) {
        const [year, month, day] = datePart.split('-');
        return `${day}/${month}/${year}`;
      }
    }
    const parsed = typeof dateStr === 'string' && dateStr.length === 10 ? parseISO(dateStr) : new Date(dateStr);
    if (!isValid(parsed)) return dateStr;
    return format(parsed, 'dd/MM/yyyy');
  } catch {
    return dateStr;
  }
}

/**
 * Parses user-entered DD/MM/YYYY string safely into database ISO YYYY-MM-DD format.
 * Prevents US-style MM/DD/YYYY parsing bugs (e.g. 01/02/2026 -> 2026-02-01, NOT 2026-01-02).
 */
export function parseDisplayDateToISO(displayStr?: string): string {
  if (!displayStr) return '';
  const trimmed = displayStr.trim();
  // Already ISO format YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed;
  }
  // DD/MM/YYYY or DD-MM-YYYY
  const match = trimmed.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (match) {
    const day = match[1].padStart(2, '0');
    const month = match[2].padStart(2, '0');
    const year = match[3];
    return `${year}-${month}-${day}`;
  }
  return trimmed;
}

/**
 * Validates whether a string matches a valid DD/MM/YYYY calendar date.
 */
export function isValidDisplayDate(str?: string): boolean {
  if (!str) return false;
  const match = str.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) return false;
  const day = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  const year = parseInt(match[3], 10);
  if (month < 1 || month > 12) return false;
  if (day < 1 || day > 31) return false;
  if (year < 1900 || year > 2100) return false;
  return true;
}

export function formatDisplayDateTime(dateStr?: string): string {
  if (!dateStr) return 'N/A';
  try {
    const parsed = new Date(dateStr);
    if (!isValid(parsed)) return dateStr;
    return format(parsed, 'dd/MM/yyyy, hh:mm a');
  } catch {
    return dateStr;
  }
}

export function getDaysRemaining(expiryDateStr: string, fromDateStr: string = TODAY_ISO): number {
  try {
    const expiry = parseISO(expiryDateStr);
    const from = parseISO(fromDateStr);
    return differenceInDays(expiry, from);
  } catch {
    return 0;
  }
}

export function isExpired(expiryDateStr: string, fromDateStr: string = TODAY_ISO): boolean {
  return getDaysRemaining(expiryDateStr, fromDateStr) < 0;
}

export function isExpiringToday(expiryDateStr: string, fromDateStr: string = TODAY_ISO): boolean {
  return getDaysRemaining(expiryDateStr, fromDateStr) === 0;
}

export function isExpiringSoon(expiryDateStr: string, thresholdDays: number = 7, fromDateStr: string = TODAY_ISO): boolean {
  const days = getDaysRemaining(expiryDateStr, fromDateStr);
  return days >= 0 && days <= thresholdDays;
}

export function calculateExpiryDate(startDateStr: string, months: number, days?: number): string {
  try {
    let date = parseISO(startDateStr);
    if (months > 0) {
      date = addMonths(date, months);
    }
    if (days && days > 0) {
      date = addDays(date, days);
    }
    // Standard membership convention: 1 month starting Oct 30 ends Nov 29 (or 30 days)
    date = addDays(date, -1);
    return format(date, 'yyyy-MM-dd');
  } catch {
    return startDateStr;
  }
}
