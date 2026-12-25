import { supabaseUrl, supabaseKey, isSupabaseConfigured } from '../lib/supabaseConfig';

export type ConnectivityStatus = 'online' | 'offline' | 'server_unreachable';

export interface ConnectivitySnapshot {
  isOnline: boolean;
  status: ConnectivityStatus;
  isChecking: boolean;
  lastCheckedAt: number | null;
}

type ConnectivityListener = (snapshot: ConnectivitySnapshot) => void;

const PROBE_TIMEOUT_MS = 6000;
const RECONNECT_POLL_MS = 10000;
const FAILURE_PROBE_COOLDOWN_MS = 2000;

let currentStatus: ConnectivityStatus = 'online';
let isChecking = false;
let lastCheckedAt: number | null = null;
let lastFailureProbeTriggerAt = 0;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let inFlightProbe: Promise<boolean> | null = null;
let listenersInitialized = false;

const listeners = new Set<ConnectivityListener>();

function getSnapshot(): ConnectivitySnapshot {
  return {
    isOnline: currentStatus === 'online',
    status: currentStatus,
    isChecking,
    lastCheckedAt
  };
}

function emitSnapshot(): void {
  const snapshot = getSnapshot();
  listeners.forEach((listener) => {
    try {
      listener(snapshot);
    } catch (err) {
      console.warn('[NetworkMonitor] Listener error:', err);
    }
  });
}

function clearReconnectPoll(): void {
  if (reconnectTimer !== null) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
}

function scheduleReconnectPoll(): void {
  if (typeof window === 'undefined' || currentStatus === 'online') {
    clearReconnectPoll();
    return;
  }
  if (reconnectTimer !== null) return;

  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    if (currentStatus !== 'online') {
      void verifyConnectivity(true);
    }
  }, RECONNECT_POLL_MS);
}

function transitionStatus(nextStatus: ConnectivityStatus): void {
  const prevStatus = currentStatus;
  currentStatus = nextStatus;
  lastCheckedAt = Date.now();

  if (nextStatus === 'online') {
    clearReconnectPoll();
    if (prevStatus !== 'online' && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('gymstax:online'));
    }
  } else {
    scheduleReconnectPoll();
  }

  emitSnapshot();
}

/**
 * Actively verifies real network & Supabase reachability instead of trusting
 * `navigator.onLine` blindly.
 */
export function verifyConnectivity(force: boolean = false): Promise<boolean> {
  if (inFlightProbe) return inFlightProbe;

  if (!force && lastCheckedAt && Date.now() - lastCheckedAt < 1500 && currentStatus === 'online') {
    return Promise.resolve(true);
  }

  // If Supabase is not configured, do not show a misleading "No Internet Connection" banner.
  if (!isSupabaseConfigured()) {
    if (currentStatus !== 'online') {
      transitionStatus('online');
    }
    return Promise.resolve(true);
  }

  isChecking = true;
  emitSnapshot();

  inFlightProbe = (async () => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);

    try {
      // Any HTTP response from Supabase Auth health endpoint confirms internet + server reachability.
      await fetch(`${supabaseUrl}/auth/v1/health`, {
        method: 'GET',
        headers: {
          apikey: supabaseKey
        },
        cache: 'no-store',
        signal: controller.signal
      });

      transitionStatus('online');
      return true;
    } catch {
      const browserSaysOffline =
        typeof navigator !== 'undefined' &&
        typeof navigator.onLine === 'boolean' &&
        navigator.onLine === false;

      transitionStatus(browserSaysOffline ? 'offline' : 'server_unreachable');
      return false;
    } finally {
      clearTimeout(timeoutId);
      isChecking = false;
      inFlightProbe = null;
      emitSnapshot();
    }
  })();

  return inFlightProbe;
}

/**
 * Called whenever any Supabase HTTP response succeeds so recovery is immediate.
 */
export function reportServerReachable(): void {
  if (currentStatus !== 'online') {
    transitionStatus('online');
  } else {
    lastCheckedAt = Date.now();
  }
}

/**
 * Triggered when a Supabase request encounters a transport failure.
 * Probes actively before declaring offline to avoid false offline banners.
 */
export function reportTransportFailure(): void {
  const now = Date.now();
  if (now - lastFailureProbeTriggerAt < FAILURE_PROBE_COOLDOWN_MS) return;
  lastFailureProbeTriggerAt = now;
  void verifyConnectivity(true);
}

export function getConnectivityStatus(): ConnectivitySnapshot {
  ensureListeners();
  return getSnapshot();
}

export function subscribeConnectivity(listener: ConnectivityListener): () => void {
  ensureListeners();
  listeners.add(listener);
  listener(getSnapshot());

  return () => {
    listeners.delete(listener);
  };
}

function ensureListeners(): void {
  if (listenersInitialized || typeof window === 'undefined') return;
  listenersInitialized = true;

  window.addEventListener('online', () => {
    void verifyConnectivity(true);
  });

  // Never trust browser 'offline' events blindly; verify with an active probe first.
  window.addEventListener('offline', () => {
    void verifyConnectivity(true);
  });

  window.addEventListener('focus', () => {
    if (currentStatus !== 'online') {
      void verifyConnectivity(true);
    }
  });

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && currentStatus !== 'online') {
        void verifyConnectivity(true);
      }
    });
  }

  // If browser claims offline at startup, verify silently rather than flashing an error toast.
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    void verifyConnectivity(true);
  }
}
