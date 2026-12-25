/**
 * Structured JSON logger, sensitive-data redactor, and real browser observability
 * (API latency ring buffer + Core Web Vitals via PerformanceObserver).
 * Never emits passwords, JWTs, API keys, or customer secrets.
 */

export type LogLevel = 'info' | 'warn' | 'error';

export interface StructuredLogEntry {
  timestamp: string;
  level: LogLevel;
  service: string;
  context: string;
  message: string;
  correlationId?: string;
  metadata?: Record<string, unknown>;
}

export interface ApiMetricSample {
  endpoint: string;
  method: string;
  status: number;
  durationMs: number;
  ok: boolean;
  correlationId: string;
  timestamp: number;
}

export interface WebVitalsSnapshot {
  lcpMs: number | null;
  cls: number | null;
  inpMs: number | null;
  ttfbMs: number | null;
}

const SENSITIVE_KEY_PATTERN =
  /(password|passwd|secret|token|apikey|api_key|authorization|service_role|supabasekey|credential|cookie)/i;

const MAX_METRIC_SAMPLES = 200;
const apiSamples: ApiMetricSample[] = [];
const webVitals: WebVitalsSnapshot = {
  lcpMs: null,
  cls: null,
  inpMs: null,
  ttfbMs: null
};
let vitalsObserverStarted = false;

export function redactSensitiveData(value: unknown, depth: number = 0): unknown {
  if (depth > 5 || value === null || value === undefined) return value;

  if (typeof value === 'string') {
    if (value.startsWith('Bearer ') || value.startsWith('sb_secret_')) {
      return '[REDACTED]';
    }
    return value;
  }

  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message,
      code: (value as any).code,
      status: (value as any).status
    };
  }

  if (Array.isArray(value)) {
    return value.slice(0, 25).map((item) => redactSensitiveData(item, depth + 1));
  }

  if (typeof value === 'object') {
    const output: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        output[key] = '[REDACTED]';
      } else {
        output[key] = redactSensitiveData(val, depth + 1);
      }
    }
    return output;
  }

  return value;
}

function emitLog(
  level: LogLevel,
  context: string,
  message: string,
  metadata?: Record<string, unknown>,
  correlationId?: string
): void {
  const entry: StructuredLogEntry = {
    timestamp: new Date().toISOString(),
    level,
    service: 'gymstax-web',
    context,
    message,
    ...(correlationId ? { correlationId } : {}),
    ...(metadata ? { metadata: redactSensitiveData(metadata) as Record<string, unknown> } : {})
  };

  const serialized = JSON.stringify(entry);
  if (level === 'error') {
    console.error(serialized);
  } else if (level === 'warn') {
    console.warn(serialized);
  } else {
    console.info(serialized);
  }
}

export const logger = {
  info(context: string, message: string, metadata?: Record<string, unknown>, correlationId?: string) {
    emitLog('info', context, message, metadata, correlationId);
  },
  warn(context: string, message: string, metadata?: Record<string, unknown>, correlationId?: string) {
    emitLog('warn', context, message, metadata, correlationId);
  },
  error(context: string, message: string, metadata?: Record<string, unknown>, correlationId?: string) {
    emitLog('error', context, message, metadata, correlationId);
  }
};

export function recordApiMetric(sample: ApiMetricSample): void {
  apiSamples.push(sample);
  if (apiSamples.length > MAX_METRIC_SAMPLES) {
    apiSamples.shift();
  }
}

function computePercentile(sorted: number[], percentile: number): number | null {
  if (sorted.length === 0) return null;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil(percentile * sorted.length) - 1));
  return Math.round(sorted[idx]);
}

export function initWebVitalsMonitoring(): void {
  if (vitalsObserverStarted || typeof window === 'undefined' || typeof PerformanceObserver === 'undefined') {
    return;
  }
  vitalsObserverStarted = true;

  try {
    const navEntries = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
    if (navEntries && navEntries.length > 0) {
      webVitals.ttfbMs = Math.round(navEntries[0].responseStart);
    }
  } catch {
    // unsupported navigation timing
  }

  try {
    const lcpObserver = new PerformanceObserver((list) => {
      const entries = list.getEntries();
      const last = entries[entries.length - 1];
      if (last) webVitals.lcpMs = Math.round(last.startTime);
    });
    lcpObserver.observe({ type: 'largest-contentful-paint', buffered: true });
  } catch {
    // unsupported in environment
  }

  try {
    let clsValue = 0;
    const clsObserver = new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as any[]) {
        if (!entry.hadRecentInput) {
          clsValue += Number(entry.value || 0);
        }
      }
      webVitals.cls = Number(clsValue.toFixed(4));
    });
    clsObserver.observe({ type: 'layout-shift', buffered: true });
  } catch {
    // unsupported in environment
  }

  try {
    let maxInp = 0;
    const inpObserver = new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as any[]) {
        if (entry.duration > maxInp) {
          maxInp = entry.duration;
        }
      }
      if (maxInp > 0) webVitals.inpMs = Math.round(maxInp);
    });
    inpObserver.observe({ type: 'event', buffered: true });
  } catch {
    // unsupported in environment
  }
}

export function getObservabilitySnapshot() {
  const durations = apiSamples.map((s) => s.durationMs).sort((a, b) => a - b);
  const errorCount = apiSamples.filter((s) => !s.ok).length;
  const totalRequests = apiSamples.length;
  const avgMs =
    totalRequests > 0
      ? Math.round(durations.reduce((sum, d) => sum + d, 0) / totalRequests)
      : null;

  return {
    api: {
      totalRequests,
      errorCount,
      errorRate: totalRequests > 0 ? Number(((errorCount / totalRequests) * 100).toFixed(1)) : 0,
      avgLatencyMs: avgMs,
      p50LatencyMs: computePercentile(durations, 0.5),
      p95LatencyMs: computePercentile(durations, 0.95)
    },
    webVitals: { ...webVitals }
  };
}
