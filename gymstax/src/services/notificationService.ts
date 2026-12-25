import { supabase } from '../lib/supabase';
import { AppNotification } from '../types';
import { getConnectivityStatus } from '../utils/networkMonitor';
import { isAuthOrSecurityError } from '../utils/errorHandler';

const ACK_QUEUE_PREFIX = 'ack_queue_gymstax_';

function isMissingRpcError(err: any): boolean {
  const msg = String(err?.message || '').toLowerCase();
  const code = String(err?.code || '').toUpperCase();
  return (
    code === 'PGRST202' ||
    code === '42883' ||
    msg.includes('could not find the function') ||
    (msg.includes('function') && msg.includes('does not exist'))
  );
}

function getAckQueueKey(gymId: string): string {
  return `${ACK_QUEUE_PREFIX}${gymId}`;
}

export function loadPendingAckIds(gymId: string): string[] {
  if (!gymId || typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(getAckQueueKey(gymId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string' && x.length > 0) : [];
  } catch {
    return [];
  }
}

function savePendingAckIds(gymId: string, ids: string[]): void {
  if (!gymId || typeof localStorage === 'undefined') return;
  try {
    const unique = Array.from(new Set(ids));
    if (unique.length === 0) {
      localStorage.removeItem(getAckQueueKey(gymId));
    } else {
      localStorage.setItem(getAckQueueKey(gymId), JSON.stringify(unique));
    }
  } catch {
    // ignore storage quota errors
  }
}

export function addPendingAckId(gymId: string, notificationId: string): void {
  if (!gymId || !notificationId) return;
  const current = loadPendingAckIds(gymId);
  if (!current.includes(notificationId)) {
    savePendingAckIds(gymId, [...current, notificationId]);
  }
}

export function removePendingAckId(gymId: string, notificationId: string): void {
  if (!gymId || !notificationId) return;
  const next = loadPendingAckIds(gymId).filter((id) => id !== notificationId);
  savePendingAckIds(gymId, next);
}

export function mapDbNotificationRow(row: any): AppNotification {
  return {
    id: String(row.id),
    title: String(row.title || 'Notification'),
    message: String(row.message || ''),
    type: (row.type || 'system') as AppNotification['type'],
    created_at: row.created_at || new Date().toISOString(),
    read: Boolean(row.read),
    metadata: row.metadata && typeof row.metadata === 'object' ? row.metadata : {}
  };
}

export function mergeDbNotifications(
  rows: any[],
  gymId: string,
  pendingAckIds: Set<string>
): AppNotification[] {
  const dedup = new Map<string, AppNotification>();

  for (const row of rows) {
    if (!row?.id) continue;
    // Cross-gym safety check: ignore any row not explicitly matching active gymId
    if (row.gym_id && row.gym_id !== gymId) continue;
    if (pendingAckIds.has(String(row.id))) continue;
    dedup.set(String(row.id), mapDbNotificationRow(row));
  }

  return Array.from(dedup.values()).sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
}

export async function fetchGymInboxNotifications(gymId: string): Promise<{
  notifications: AppNotification[];
  missingTable?: boolean;
}> {
  if (!gymId) return { notifications: [] };

  const { data, error } = await supabase
    .from('gymstax_notifications')
    .select('id, gym_id, title, message, type, read, metadata, created_at')
    .eq('gym_id', gymId)
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) {
    const code = String(error.code || '').toUpperCase();
    const msg = String(error.message || '').toLowerCase();
    if (code === '42P01' || code === 'PGRST205' || msg.includes('does not exist') || msg.includes('could not find the table')) {
      return { notifications: [], missingTable: true };
    }
    throw error;
  }

  const pendingAck = new Set(loadPendingAckIds(gymId));
  return {
    notifications: mergeDbNotifications(data || [], gymId, pendingAck)
  };
}

/**
 * Deletes an acknowledged/opened notification from Supabase ONLY after owner interaction.
 * Keeps `gymstax_admin_broadcast_logs` completely untouched for admin audit history.
 * If offline/transient failure occurs, retains ID in pending queue for automatic retry on reconnect.
 */
export async function acknowledgeAndDeleteNotification(
  gymId: string,
  notificationId: string
): Promise<{ confirmed: boolean; transientFailure: boolean }> {
  if (!gymId || !notificationId) {
    return { confirmed: false, transientFailure: false };
  }

  addPendingAckId(gymId, notificationId);

  if (!getConnectivityStatus().isOnline) {
    return { confirmed: false, transientFailure: true };
  }

  try {
    // 1. Prefer SECURITY DEFINER RPC (strictly scoped by is_gym_owner(v_gym_id))
    const { error: rpcErr } = await supabase.rpc('acknowledge_gym_notification', {
      p_notification_id: notificationId
    });

    if (!rpcErr) {
      removePendingAckId(gymId, notificationId);
      return { confirmed: true, transientFailure: false };
    }

    if (!isMissingRpcError(rpcErr)) {
      if (isAuthOrSecurityError(rpcErr)) {
        removePendingAckId(gymId, notificationId);
        return { confirmed: false, transientFailure: false };
      }
      return { confirmed: false, transientFailure: true };
    }

    // 2. Fallback to direct owner-scoped DELETE (never deletes broadcast_logs)
    const { error: delErr } = await supabase
      .from('gymstax_notifications')
      .delete()
      .eq('id', notificationId)
      .eq('gym_id', gymId);

    if (delErr) {
      if (isAuthOrSecurityError(delErr)) {
        removePendingAckId(gymId, notificationId);
        return { confirmed: false, transientFailure: false };
      }
      return { confirmed: false, transientFailure: true };
    }

    removePendingAckId(gymId, notificationId);
    return { confirmed: true, transientFailure: false };
  } catch {
    return { confirmed: false, transientFailure: true };
  }
}

export async function flushPendingNotificationAcks(gymId: string): Promise<void> {
  if (!gymId || !getConnectivityStatus().isOnline) return;
  const queued = loadPendingAckIds(gymId);
  if (queued.length === 0) return;

  for (const id of queued) {
    const res = await acknowledgeAndDeleteNotification(gymId, id);
    if (res.transientFailure) {
      break;
    }
  }
}
