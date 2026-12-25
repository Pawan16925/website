import { createClient } from '@supabase/supabase-js';
import {
  supabaseUrl,
  supabaseKey,
  isSupabaseConfigured,
  getSupabaseConfigIssue
} from './supabaseConfig';
import {
  reportServerReachable,
  reportTransportFailure
} from '../utils/networkMonitor';
import { CircuitBreaker, CircuitBreakerOpenError } from '../utils/resilience';
import { logger, recordApiMetric } from '../utils/logger';
import { generateUUID } from '../utils/uuid';

export { isSupabaseConfigured, getSupabaseConfigIssue, supabaseUrl };

const REQUEST_TIMEOUT_MS = 15000;
const MAX_IDEMPOTENT_RETRIES = 2;
const RETRY_BASE_DELAY_MS = 400;
const RETRYABLE_HTTP_STATUSES = new Set([408, 429, 502, 503, 504]);

export const supabaseCircuitBreaker = new CircuitBreaker(5, 15000);

if (typeof window !== 'undefined') {
  window.addEventListener('gymstax:online', () => {
    supabaseCircuitBreaker.reset();
  });
}

export class SupabaseRequestError extends Error {
  code: string;
  status?: number;
  isTimeout?: boolean;
  isNetworkError?: boolean;
  correlationId?: string;

  constructor(
    message: string,
    code: string,
    status?: number,
    flags?: { isTimeout?: boolean; isNetworkError?: boolean; correlationId?: string }
  ) {
    super(message);
    this.name = flags?.isTimeout ? 'TimeoutError' : 'SupabaseRequestError';
    this.code = code;
    this.status = status;
    this.isTimeout = flags?.isTimeout;
    this.isNetworkError = flags?.isNetworkError;
    this.correlationId = flags?.correlationId;
  }
}

function getRequestUrl(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.toString();
  return input.url;
}

function getEndpointPath(rawUrl: string): string {
  try {
    return new URL(rawUrl).pathname;
  } catch {
    return rawUrl;
  }
}

function getRequestMethod(input: RequestInfo | URL, init?: RequestInit): string {
  if (init?.method) return init.method.toUpperCase();
  if (typeof Request !== 'undefined' && input instanceof Request) {
    return input.method.toUpperCase();
  }
  return 'GET';
}

function isRetryableRequest(url: string, method: string): boolean {
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return true;
  }
  // Auth token sign-in / refresh requests are safe to retry on transient 5xx/network errors
  return method === 'POST' && url.includes('/auth/v1/token');
}

function buildHeadersWithCorrelation(
  input: RequestInfo | URL,
  init: RequestInit | undefined,
  correlationId: string
): Headers {
  const headers = new Headers(
    init?.headers ?? (typeof Request !== 'undefined' && input instanceof Request ? input.headers : undefined)
  );
  if (!headers.has('x-correlation-id')) {
    headers.set('x-correlation-id', correlationId);
  }
  return headers;
}

function sleep(ms: number, externalSignal?: AbortSignal | null): Promise<void> {
  return new Promise((resolve, reject) => {
    if (externalSignal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }

    const timer = setTimeout(() => {
      externalSignal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);

    function onAbort() {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    }

    externalSignal?.addEventListener('abort', onAbort, { once: true });
  });
}

async function fetchAttempt(
  input: RequestInfo | URL,
  init: RequestInit | undefined,
  timeoutMs: number,
  correlationId: string
): Promise<Response> {
  const controller = new AbortController();
  const externalSignal = init?.signal ?? (input instanceof Request ? input.signal : undefined);

  if (externalSignal?.aborted) {
    throw new DOMException('The operation was aborted.', 'AbortError');
  }

  let didTimeout = false;
  const onExternalAbort = () => controller.abort();
  externalSignal?.addEventListener('abort', onExternalAbort, { once: true });

  const timeoutId = setTimeout(() => {
    didTimeout = true;
    controller.abort();
  }, timeoutMs);

  const headers = buildHeadersWithCorrelation(input, init, correlationId);

  try {
    const requestInput = input instanceof Request ? input.clone() : input;
    const response = await fetch(requestInput, {
      ...init,
      headers,
      signal: controller.signal
    });
    reportServerReachable();
    return response;
  } catch (err: any) {
    if (didTimeout) {
      throw new SupabaseRequestError(
        'Request timed out. The server took too long to respond.',
        'REQUEST_TIMEOUT',
        504,
        { isTimeout: true, correlationId }
      );
    }

    if (externalSignal?.aborted || err?.name === 'AbortError') {
      throw err;
    }

    throw new SupabaseRequestError(
      err?.message || 'Failed to fetch from Supabase.',
      'NETWORK_ERROR',
      undefined,
      { isNetworkError: true, correlationId }
    );
  } finally {
    clearTimeout(timeoutId);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}

/**
 * Custom Supabase fetch wrapper providing:
 * - Per-request AbortController timeouts (prevents hanging loaders)
 * - Controlled exponential-backoff retries for safe/idempotent requests
 * - Circuit breaker protection against cascading retry storms
 * - Correlation ID tracing & rolling latency metrics (zero sensitive logging)
 */
async function resilientSupabaseFetch(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<Response> {
  const url = getRequestUrl(input);
  const endpoint = getEndpointPath(url);
  const method = getRequestMethod(input, init);
  const correlationId = generateUUID();

  const circuitCheck = supabaseCircuitBreaker.allowRequest();
  if (!circuitCheck.allowed) {
    logger.warn('SupabaseFetch', 'Circuit breaker prevented request', {
      endpoint,
      method,
      retryAfterMs: circuitCheck.retryAfterMs
    }, correlationId);
    throw new CircuitBreakerOpenError(circuitCheck.retryAfterMs);
  }

  const canRetry = isRetryableRequest(url, method);
  const maxAttempts = canRetry ? MAX_IDEMPOTENT_RETRIES + 1 : 1;
  const externalSignal = init?.signal ?? (input instanceof Request ? input.signal : undefined);
  const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();

  let lastError: unknown;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const response = await fetchAttempt(input, init, REQUEST_TIMEOUT_MS, correlationId);
      const durationMs = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt);

      if (response.status >= 500 || response.status === 408) {
        if (canRetry && RETRYABLE_HTTP_STATUSES.has(response.status) && attempt < maxAttempts - 1) {
          const backoffMs = RETRY_BASE_DELAY_MS * Math.pow(2, attempt) + Math.floor(Math.random() * 150);
          await sleep(backoffMs, externalSignal);
          continue;
        }
        supabaseCircuitBreaker.recordTransientFailure();
      } else if (response.status === 429 && canRetry && attempt < maxAttempts - 1) {
        const retryAfterHeader = response.headers.get('Retry-After');
        const parsedRetrySec = retryAfterHeader ? Number(retryAfterHeader) : NaN;
        const backoffMs =
          !isNaN(parsedRetrySec) && parsedRetrySec > 0 && parsedRetrySec <= 3
            ? parsedRetrySec * 1000
            : RETRY_BASE_DELAY_MS * Math.pow(2, attempt) + Math.floor(Math.random() * 150);
        await sleep(backoffMs, externalSignal);
        continue;
      } else {
        // Any 2xx-4xx (non-5xx/non-408) response confirms upstream connectivity is healthy
        supabaseCircuitBreaker.recordSuccess();
      }

      recordApiMetric({
        endpoint,
        method,
        status: response.status,
        durationMs,
        ok: response.status < 500,
        correlationId,
        timestamp: Date.now()
      });

      return response;
    } catch (err: any) {
      lastError = err;

      if (externalSignal?.aborted || (err?.name === 'AbortError' && !err?.isTimeout)) {
        throw err;
      }

      if (attempt < maxAttempts - 1) {
        const backoffMs = RETRY_BASE_DELAY_MS * Math.pow(2, attempt) + Math.floor(Math.random() * 150);
        await sleep(backoffMs, externalSignal);
        continue;
      }
    }
  }

  const durationMs = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt);
  supabaseCircuitBreaker.recordTransientFailure();
  recordApiMetric({
    endpoint,
    method,
    status: lastError instanceof SupabaseRequestError && lastError.status ? lastError.status : 0,
    durationMs,
    ok: false,
    correlationId,
    timestamp: Date.now()
  });

  if (lastError instanceof SupabaseRequestError && lastError.isNetworkError) {
    reportTransportFailure();
  }

  logger.error(
    'SupabaseFetch',
    'Supabase request failed after attempts',
    {
      endpoint,
      method,
      durationMs,
      circuitState: supabaseCircuitBreaker.getState(),
      error: lastError
    },
    correlationId
  );

  throw lastError;
}

async function unconfiguredSupabaseFetch(): Promise<Response> {
  throw new SupabaseRequestError(
    getSupabaseConfigIssue() || 'Supabase is not configured.',
    'SUPABASE_NOT_CONFIGURED'
  );
}

export interface SystemReadinessResult {
  configured: boolean;
  authHealthy: boolean;
  latencyMs: number | null;
  circuitState: string;
  detail: string;
}

export async function checkSystemReadiness(): Promise<SystemReadinessResult> {
  const issue = getSupabaseConfigIssue();
  if (issue) {
    return {
      configured: false,
      authHealthy: false,
      latencyMs: null,
      circuitState: supabaseCircuitBreaker.getState(),
      detail: issue
    };
  }

  const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch(`${supabaseUrl}/auth/v1/health`, {
      method: 'GET',
      headers: {
        apikey: supabaseKey,
        'x-correlation-id': generateUUID()
      },
      cache: 'no-store',
      signal: controller.signal
    });
    const latencyMs = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt);
    return {
      configured: true,
      authHealthy: res.ok,
      latencyMs,
      circuitState: supabaseCircuitBreaker.getState(),
      detail: res.ok ? `Connected (${latencyMs}ms)` : `Auth health returned HTTP ${res.status}`
    };
  } catch (err: any) {
    const latencyMs = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt);
    return {
      configured: true,
      authHealthy: false,
      latencyMs,
      circuitState: supabaseCircuitBreaker.getState(),
      detail: err?.message || 'Unable to reach Supabase health endpoint'
    };
  } finally {
    clearTimeout(timeoutId);
  }
}

export const supabase = isSupabaseConfigured()
  ? createClient(supabaseUrl, supabaseKey, {
      global: {
        fetch: resilientSupabaseFetch
      },
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      }
    })
  : createClient('https://unconfigured.supabase.invalid', 'unconfigured-key', {
      global: {
        fetch: unconfiguredSupabaseFetch
      },
      auth: {
        persistSession: false,
        autoRefreshToken: false
      }
    });
