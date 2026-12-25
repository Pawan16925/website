/**
 * Production resilience primitives:
 * - CircuitBreaker (prevents cascading retry storms during upstream outages)
 * - SlidingWindowRateLimiter (client-side burst/spam guard complementing server limits)
 * - InFlightDeduplicator (coalesces duplicate concurrent reads)
 * - Bounded concurrency queue (prevents browser/connection-pool exhaustion)
 */

export type CircuitState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

export class CircuitBreakerOpenError extends Error {
  code = 'CIRCUIT_OPEN';
  retryAfterMs: number;

  constructor(retryAfterMs: number) {
    super(`Service temporarily paused after repeated failures. Retrying in ${Math.ceil(retryAfterMs / 1000)}s.`);
    this.name = 'CircuitBreakerOpenError';
    this.retryAfterMs = retryAfterMs;
  }
}

export class CircuitBreaker {
  private state: CircuitState = 'CLOSED';
  private consecutiveFailures = 0;
  private openedAt = 0;
  private halfOpenProbeInFlight = false;

  constructor(
    private readonly failureThreshold: number = 5,
    private readonly cooldownMs: number = 15000
  ) {}

  getState(): CircuitState {
    if (this.state === 'OPEN' && Date.now() - this.openedAt >= this.cooldownMs) {
      return 'HALF_OPEN';
    }
    return this.state;
  }

  allowRequest(): { allowed: boolean; isProbe: boolean; retryAfterMs: number } {
    const current = this.getState();

    if (current === 'CLOSED') {
      return { allowed: true, isProbe: false, retryAfterMs: 0 };
    }

    if (current === 'OPEN') {
      const remaining = Math.max(0, this.cooldownMs - (Date.now() - this.openedAt));
      return { allowed: false, isProbe: false, retryAfterMs: remaining };
    }

    // HALF_OPEN: allow one probe at a time
    if (!this.halfOpenProbeInFlight) {
      this.state = 'HALF_OPEN';
      this.halfOpenProbeInFlight = true;
      return { allowed: true, isProbe: true, retryAfterMs: 0 };
    }

    return { allowed: false, isProbe: false, retryAfterMs: 1000 };
  }

  recordSuccess(): void {
    this.state = 'CLOSED';
    this.consecutiveFailures = 0;
    this.openedAt = 0;
    this.halfOpenProbeInFlight = false;
  }

  recordTransientFailure(): void {
    this.halfOpenProbeInFlight = false;
    this.consecutiveFailures += 1;
    if (this.state === 'HALF_OPEN' || this.consecutiveFailures >= this.failureThreshold) {
      this.state = 'OPEN';
      this.openedAt = Date.now();
    }
  }

  reset(): void {
    this.recordSuccess();
  }
}

export class SlidingWindowRateLimiter {
  private timestamps: number[] = [];

  constructor(
    private readonly maxRequests: number,
    private readonly windowMs: number
  ) {}

  tryConsume(): { allowed: boolean; retryAfterMs: number } {
    const now = Date.now();
    this.timestamps = this.timestamps.filter((ts) => now - ts < this.windowMs);

    if (this.timestamps.length >= this.maxRequests) {
      const oldest = this.timestamps[0];
      const retryAfterMs = Math.max(0, this.windowMs - (now - oldest));
      return { allowed: false, retryAfterMs };
    }

    this.timestamps.push(now);
    return { allowed: true, retryAfterMs: 0 };
  }

  reset(): void {
    this.timestamps = [];
  }
}

export class InFlightDeduplicator {
  private inFlight = new Map<string, Promise<unknown>>();

  run<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const existing = this.inFlight.get(key) as Promise<T> | undefined;
    if (existing) return existing;

    const promise = fn().finally(() => {
      this.inFlight.delete(key);
    });
    this.inFlight.set(key, promise);
    return promise;
  }
}

export async function runWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  if (items.length === 0) return [];
  const limit = Math.max(1, Math.min(concurrency, items.length));
  const results: R[] = new Array(items.length);
  let nextIndex = 0;

  async function runWorker() {
    while (true) {
      const current = nextIndex;
      nextIndex += 1;
      if (current >= items.length) break;
      results[current] = await worker(items[current], current);
    }
  }

  await Promise.all(Array.from({ length: limit }, () => runWorker()));
  return results;
}
