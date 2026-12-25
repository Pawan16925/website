import { GymStaxSubscription, GymStaxSubscriptionStatus } from '../types';
import { formatDisplayDate } from './dateUtils';

export const ADMIN_CONTACT_PHONE = '8816925215';

/**
 * Evaluates the real-time active status of a gym's GymStax platform subscription.
 * Handles both database status flag and timestamp validity against wall-clock time.
 */
export function isSubscriptionActive(sub: GymStaxSubscription | null | undefined): boolean {
  if (!sub) return true; // Grace fallback while loading

  if (sub.status === 'suspended') return false;
  if (sub.status === 'expired') return false;

  const now = Date.now();

  if (sub.status === 'active') {
    if (!sub.subscription_ends_at) return true;
    return new Date(sub.subscription_ends_at).getTime() > now;
  }

  if (sub.status === 'trial') {
    if (!sub.trial_ends_at) return true;
    return new Date(sub.trial_ends_at).getTime() > now;
  }

  return false;
}

/**
 * Returns the effective status accounting for expired timestamps.
 */
export function getEffectiveSubscriptionStatus(
  sub: GymStaxSubscription | null | undefined
): GymStaxSubscriptionStatus {
  if (!sub) return 'trial';

  if (sub.status === 'suspended') return 'suspended';

  const now = Date.now();

  if (sub.status === 'active') {
    if (sub.subscription_ends_at && new Date(sub.subscription_ends_at).getTime() <= now) {
      return 'expired';
    }
    return 'active';
  }

  if (sub.status === 'trial') {
    if (sub.trial_ends_at && new Date(sub.trial_ends_at).getTime() <= now) {
      return 'expired';
    }
    return 'trial';
  }

  return 'expired';
}

/**
 * Calculates remaining trial days (0 if expired).
 */
export function getTrialDaysRemaining(sub: GymStaxSubscription | null | undefined): number {
  if (!sub || !sub.trial_ends_at) return 0;
  const diff = new Date(sub.trial_ends_at).getTime() - Date.now();
  return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
}

/**
 * Calculates remaining active subscription days (0 if expired).
 */
export function getSubscriptionDaysRemaining(sub: GymStaxSubscription | null | undefined): number {
  if (!sub || !sub.subscription_ends_at) return 0;
  const diff = new Date(sub.subscription_ends_at).getTime() - Date.now();
  return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
}

/**
 * Formats ISO timestamp to DD/MM/YYYY
 */
export function formatSubscriptionDate(isoDate?: string | null): string {
  if (!isoDate) return '—';
  return formatDisplayDate(isoDate);
}

/**
 * Generates direct WhatsApp URL to GymStax Admin
 */
export function getAdminWhatsAppUrl(gymName?: string, ownerName?: string, phone?: string): string {
  const parts = [
    'Hello GymStax Admin, I want to activate/renew my GymStax Platform Subscription.'
  ];
  if (gymName) parts.push(`Gym Name: ${gymName}`);
  if (ownerName) parts.push(`Owner: ${ownerName}`);
  if (phone) parts.push(`Phone: ${phone}`);

  const message = encodeURIComponent(parts.join('\n'));
  return `https://wa.me/91${ADMIN_CONTACT_PHONE}?text=${message}`;
}
