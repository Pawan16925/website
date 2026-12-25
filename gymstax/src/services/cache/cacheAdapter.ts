/**
 * Scalable Cache Interface & Tenant-Isolated Browser Cache Implementation.
 * Designed so a server-side Redis / Upstash REST adapter can implement `CacheAdapter`
 * when GymStax introduces a dedicated BFF/API tier, while keeping Supabase as the
 * single source of truth for persistent business data.
 */

export interface CacheStats {
  hits: number;
  misses: number;
  evictions: number;
  hitRate: number;
  entries: number;
}

export interface CacheAdapter {
  get<T>(namespace: string, tenantId: string, key: string): { data: T; isStale: boolean; timestamp: number } | null;
  set<T>(namespace: string, tenantId: string, key: string, value: T, ttlMs?: number): void;
  invalidate(namespace: string, tenantId: string, key?: string): void;
  purgeTenant(tenantId: string): void;
  purgeAll(): void;
  getStats(): CacheStats;
}

export interface CacheEnvelope<T> {
  gymId: string;
  table: string;
  data: T;
  timestamp: number;
  expiresAt: number;
  version: number;
}

const CACHE_VERSION = 3;
const CACHE_PREFIX = 'gymstax_';
const DEFAULT_TTL_MS = 15 * 60 * 1000; // 15 minutes
const MAX_MEMORY_ENTRIES = 100;

function sanitizeForCache(data: any): any {
  if (!data) return data;
  if (Array.isArray(data)) {
    return data.map(sanitizeForCache);
  }
  if (typeof data === 'object') {
    const copy = { ...data };
    delete copy.password;
    delete copy.access_token;
    delete copy.refresh_token;
    delete copy.secret;
    return copy;
  }
  return data;
}

export function buildTenantCacheKey(namespace: string, tenantId: string, key: string): string {
  const safeNs = namespace.replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeTenant = (tenantId || 'default').replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeKey = key.replace(/[^a-zA-Z0-9_-]/g, '_');
  return `${safeNs}${safeTenant}_${safeKey}`;
}

export class BrowserTenantCacheAdapter implements CacheAdapter {
  private memoryStore = new Map<string, CacheEnvelope<unknown>>();
  private hits = 0;
  private misses = 0;
  private evictions = 0;

  get<T>(
    namespace: string,
    tenantId: string,
    key: string,
    maxAgeMs?: number
  ): { data: T; isStale: boolean; timestamp: number } | null {
    if (!tenantId) return null;
    const storageKey = buildTenantCacheKey(namespace, tenantId, key);

    // 1. Check fast in-memory LRU map first
    const memEntry = this.memoryStore.get(storageKey) as CacheEnvelope<T> | undefined;
    if (memEntry && memEntry.version === CACHE_VERSION && memEntry.gymId === tenantId) {
      const expired =
        maxAgeMs !== undefined
          ? Date.now() - memEntry.timestamp > maxAgeMs
          : Date.now() > memEntry.expiresAt;
      if (!expired) {
        // Refresh LRU order
        this.memoryStore.delete(storageKey);
        this.memoryStore.set(storageKey, memEntry);
        this.hits += 1;
        return { data: memEntry.data, isStale: false, timestamp: memEntry.timestamp };
      }
      this.memoryStore.delete(storageKey);
    }

    // 2. Check persisted localStorage cache
    if (typeof localStorage === 'undefined') {
      this.misses += 1;
      return null;
    }

    const raw = localStorage.getItem(storageKey);
    if (!raw) {
      this.misses += 1;
      return null;
    }

    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && 'gymId' in parsed && 'data' in parsed) {
        const envelope = parsed as CacheEnvelope<T>;
        if (envelope.version !== CACHE_VERSION || envelope.gymId !== tenantId) {
          localStorage.removeItem(storageKey);
          this.misses += 1;
          return null;
        }

        const age = Date.now() - (envelope.timestamp || 0);
        const isStale =
          maxAgeMs !== undefined ? age > maxAgeMs : Date.now() > (envelope.expiresAt || 0);

        if (!isStale) {
          this.trackMemoryEntry(storageKey, envelope);
          this.hits += 1;
        } else {
          this.misses += 1;
        }

        return {
          data: envelope.data,
          isStale,
          timestamp: envelope.timestamp
        };
      }
    } catch {
      try {
        localStorage.removeItem(storageKey);
      } catch {
        // ignore storage cleanup errors
      }
    }

    this.misses += 1;
    return null;
  }

  set<T>(
    namespace: string,
    tenantId: string,
    key: string,
    value: T,
    ttlMs: number = DEFAULT_TTL_MS
  ): void {
    if (!tenantId) return;
    const storageKey = buildTenantCacheKey(namespace, tenantId, key);
    const now = Date.now();
    const envelope: CacheEnvelope<T> = {
      gymId: tenantId,
      table: key,
      data: sanitizeForCache(value),
      timestamp: now,
      expiresAt: now + Math.max(1000, ttlMs),
      version: CACHE_VERSION
    };

    this.trackMemoryEntry(storageKey, envelope);

    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(storageKey, JSON.stringify(envelope));
      } catch {
        // Quota exceeded or storage disabled; memory store still serves session cleanly
      }
    }
  }

  invalidate(namespace: string, tenantId: string, key?: string): void {
    if (!tenantId) return;
    if (key) {
      const storageKey = buildTenantCacheKey(namespace, tenantId, key);
      this.memoryStore.delete(storageKey);
      if (typeof localStorage !== 'undefined') {
        try {
          localStorage.removeItem(storageKey);
        } catch {
          // ignore
        }
      }
      return;
    }

    this.purgeTenant(tenantId, namespace);
  }

  purgeTenant(tenantId: string, namespace: string = CACHE_PREFIX): void {
    if (!tenantId) return;
    const prefix = `${namespace.replace(/[^a-zA-Z0-9_-]/g, '_')}${tenantId.replace(/[^a-zA-Z0-9_-]/g, '_')}_`;

    for (const key of Array.from(this.memoryStore.keys())) {
      if (key.startsWith(prefix)) {
        this.memoryStore.delete(key);
      }
    }

    if (typeof localStorage !== 'undefined') {
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith(prefix)) {
          keysToRemove.push(k);
        }
      }
      keysToRemove.forEach((k) => {
        try {
          localStorage.removeItem(k);
        } catch {
          // ignore
        }
      });
    }
  }

  purgeAll(): void {
    this.memoryStore.clear();
    if (typeof localStorage === 'undefined') return;

    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && (k.startsWith(CACHE_PREFIX) || k.includes('_cleared_member_notifs'))) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => {
      try {
        localStorage.removeItem(k);
      } catch {
        // ignore
      }
    });
  }

  getStats(): CacheStats {
    const total = this.hits + this.misses;
    return {
      hits: this.hits,
      misses: this.misses,
      evictions: this.evictions,
      hitRate: total > 0 ? Number(((this.hits / total) * 100).toFixed(1)) : 0,
      entries: this.memoryStore.size
    };
  }

  private trackMemoryEntry<T>(storageKey: string, envelope: CacheEnvelope<T>): void {
    if (this.memoryStore.has(storageKey)) {
      this.memoryStore.delete(storageKey);
    } else if (this.memoryStore.size >= MAX_MEMORY_ENTRIES) {
      const oldestKey = this.memoryStore.keys().next().value;
      if (oldestKey) {
        this.memoryStore.delete(oldestKey);
        this.evictions += 1;
      }
    }
    this.memoryStore.set(storageKey, envelope);
  }
}

export const tenantCache = new BrowserTenantCacheAdapter();
