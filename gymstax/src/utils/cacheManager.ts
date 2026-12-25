/**
 * Cache Management facade for GymStax.
 * Delegates to the tenant-isolated `tenantCache` (CacheAdapter implementation).
 */
import { tenantCache, buildTenantCacheKey } from '../services/cache/cacheAdapter';

const CACHE_PREFIX = 'gymstax_';

export function getGymStorageKey(gymId: string, table: string): string {
  return buildTenantCacheKey(CACHE_PREFIX, gymId, table);
}

export function setGymCache<T>(gymId: string, table: string, data: T, ttlMs?: number): void {
  tenantCache.set(CACHE_PREFIX, gymId, table, data, ttlMs);
}

export function getGymCache<T>(
  gymId: string,
  table: string,
  maxAgeMs: number = 15 * 60 * 1000
): { data: T; isStale: boolean; timestamp: number } | null {
  return tenantCache.get<T>(CACHE_PREFIX, gymId, table, maxAgeMs);
}

export function invalidateGymCache(gymId: string, table?: string): void {
  tenantCache.invalidate(CACHE_PREFIX, gymId, table);
}

export function purgeAllUserCacheOnLogout(currentGymId?: string): void {
  if (currentGymId) {
    tenantCache.purgeTenant(currentGymId);
  }

  if (typeof localStorage !== 'undefined') {
    const globalKeys = [
      'gymstax_real_session_user_id',
      'gymstax_pending_registration',
      'gymstax_real_db_users',
      'gymstax_real_db_gyms',
      'gymstax_real_db_subscriptions'
    ];
    globalKeys.forEach((k) => {
      try {
        localStorage.removeItem(k);
      } catch {
        // ignore
      }
    });
  }

  tenantCache.purgeAll();
}
