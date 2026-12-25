import { supabase, isSupabaseConfigured, getSupabaseConfigIssue } from '../lib/supabase';
import {
  AdminGymRecord,
  AdminStats,
  GymStaxSubscription,
  GymStaxSubscriptionStatus,
  GymStaxNotification,
  PaginatedResult,
  AdminBroadcastLog
} from '../types';
import { getEffectiveSubscriptionStatus } from '../utils/subscription';
import { generateUUID } from '../utils/uuid';
import { getUserFriendlyErrorMessage } from '../utils/errorHandler';
import { InFlightDeduplicator } from '../utils/resilience';
import { escapeCsvCell, sanitizeText } from '../utils/validation';
import { whatsappService, WhatsAppNotificationResult } from './whatsappService';

const adminReadDeduplicator = new InFlightDeduplicator();
const notificationSendDeduplicator = new InFlightDeduplicator();
const recentBroadcastSignatures = new Map<string, { timestamp: number; count: number; logId?: string }>();

export interface AuditLogEntry {
  id: string;
  actor_id?: string | null;
  actor_role: string;
  gym_id?: string | null;
  action: string;
  entity_type: string;
  entity_id?: string | null;
  details: Record<string, any>;
  created_at: string;
}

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

function requireSupabaseConfigured(): void {
  if (!isSupabaseConfigured()) {
    throw new Error(getSupabaseConfigIssue() || 'Supabase is not configured. Please check your .env settings.');
  }
}

export const adminService = {
  /**
   * Verify if a user profile has platform admin privileges.
   */
  async verifyAdminRole(userId: string): Promise<boolean> {
    requireSupabaseConfigured();

    const { data, error } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', userId)
      .maybeSingle();

    if (error) {
      throw new Error(getUserFriendlyErrorMessage(error, 'Unable to verify administrator role.'));
    }
    if (!data) return false;
    return data.role === 'platform_admin';
  },

  /**
   * Fetch aggregate platform statistics (total gyms, status breakdown, members, revenue).
   */
  async fetchAdminDashboardStats(): Promise<AdminStats> {
    return adminReadDeduplicator.run('admin:dashboard-stats', async () => {
      requireSupabaseConfigured();

      const { data: rpcStats, error: rpcErr } = await supabase.rpc('admin_get_dashboard_stats');
      if (!rpcErr && rpcStats) {
        const totalGyms = Number(rpcStats.total_gyms) || 0;
        const activeGyms = Number(rpcStats.active_gyms) || 0;
        const trialGyms = Number(rpcStats.trial_gyms) || 0;
        const expiredGyms = Number(rpcStats.expired_gyms) || 0;
        const suspendedGyms = Number(rpcStats.suspended_gyms) || 0;
        const totalMembers = Number(rpcStats.total_members) || 0;
        const totalRevenue = Number(rpcStats.total_revenue) || 0;

        return {
          total_gyms: totalGyms,
          active_gyms: activeGyms,
          trial_gyms: trialGyms,
          expired_gyms: expiredGyms,
          suspended_gyms: suspendedGyms,
          total_members: totalMembers,
          total_revenue: totalRevenue,
          totalGyms,
          activeGyms,
          trialGyms,
          expiredGyms,
          suspendedGyms,
          totalMembers,
          totalRevenue,
          active_subscriptions: activeGyms,
          expiring_soon_subscriptions: 0
        };
      }

      if (rpcErr && !isMissingRpcError(rpcErr)) {
        throw rpcErr;
      }

      // Backward-compatible fallback if updated schema.sql RPC has not been executed yet
      const allRecords = await this.fetchAllAdminGymRecords();

      let activeGyms = 0;
      let trialGyms = 0;
      let expiredGyms = 0;
      let suspendedGyms = 0;
      let totalMembers = 0;
      let totalRevenue = 0;

      allRecords.forEach((r) => {
        if (r.effectiveStatus === 'active') activeGyms++;
        else if (r.effectiveStatus === 'trial') trialGyms++;
        else if (r.effectiveStatus === 'expired') expiredGyms++;
        else if (r.effectiveStatus === 'suspended') suspendedGyms++;
        totalMembers += r.total_members || 0;
        totalRevenue += r.total_revenue || 0;
      });

      const totalGyms = allRecords.length;

      return {
        total_gyms: totalGyms,
        active_gyms: activeGyms,
        trial_gyms: trialGyms,
        expired_gyms: expiredGyms,
        suspended_gyms: suspendedGyms,
        total_members: totalMembers,
        total_revenue: totalRevenue,
        totalGyms,
        activeGyms,
        trialGyms,
        expiredGyms,
        suspendedGyms,
        totalMembers,
        totalRevenue,
        active_subscriptions: activeGyms,
        expiring_soon_subscriptions: 0
      };
    });
  },

  /**
   * Unified data retrieval engine: seamlessly links Supabase Auth, profiles, gyms,
   * gymstax_subscriptions, members, and payments into rich AdminGymRecord objects.
   */
  async fetchAllAdminGymRecords(): Promise<AdminGymRecord[]> {
    requireSupabaseConfigured();

    // 1. Fetch all registered gym owner profiles (excluding platform admin)
    const { data: rawProfiles, error: profilesError } = await supabase
      .from('profiles')
      .select('*')
      .order('created_at', { ascending: false });

    if (profilesError) {
      throw profilesError;
    }

    const ownerProfiles = (rawProfiles || []).filter(
      (p) => p.email?.toLowerCase() !== 'admin@gymstax.in' && p.role !== 'platform_admin'
    );

    // 2. Fetch all gyms
    const { data: rawGyms, error: gymsError } = await supabase
      .from('gyms')
      .select('*')
      .order('created_at', { ascending: false });

    if (gymsError) {
      throw gymsError;
    }

    const gymsList = rawGyms || [];

    // 3. Fetch all subscriptions
    const { data: rawSubs, error: subsError } = await supabase
      .from('gymstax_subscriptions')
      .select('*');

    if (subsError) {
      throw subsError;
    }

    const subMap = new Map<string, GymStaxSubscription>();
    (rawSubs || []).forEach((s) => subMap.set(s.gym_id, s));

    // 4. Fetch members count
    const memberCountMap = new Map<string, { total: number; active: number }>();
    const { data: members, error: membersError } = await supabase
      .from('members')
      .select('id, gym_id, status');
    if (membersError) {
      throw membersError;
    }
    (members || []).forEach((m) => {
      const curr = memberCountMap.get(m.gym_id) || { total: 0, active: 0 };
      curr.total += 1;
      if (m.status === 'active') curr.active += 1;
      memberCountMap.set(m.gym_id, curr);
    });

    // 5. Fetch payments
    const paymentMap = new Map<string, { count: number; revenue: number }>();
    const { data: payments, error: paymentsError } = await supabase
      .from('payments')
      .select('id, gym_id, amount_paid');
    if (paymentsError) {
      throw paymentsError;
    }
    (payments || []).forEach((p: any) => {
      const curr = paymentMap.get(p.gym_id) || { count: 0, revenue: 0 };
      curr.count += 1;
      curr.revenue += Number(p.amount_paid) || 0;
      paymentMap.set(p.gym_id, curr);
    });

    // Maps for fast cross-referencing
    const profileMap = new Map<string, any>();
    ownerProfiles.forEach((p) => profileMap.set(p.id, p));

    const gymsByOwnerId = new Map<string, any[]>();
    gymsList.forEach((g) => {
      const list = gymsByOwnerId.get(g.owner_id) || [];
      list.push(g);
      gymsByOwnerId.set(g.owner_id, list);
    });

    const records: AdminGymRecord[] = [];
    const processedGymIds = new Set<string>();

    // Step A: Process all existing gyms in database
    gymsList.forEach((gym) => {
      processedGymIds.add(gym.id);
      const owner = profileMap.get(gym.owner_id);
      const sub = subMap.get(gym.id) || null;
      const counts = memberCountMap.get(gym.id) || { total: 0, active: 0 };
      const paymentStats = paymentMap.get(gym.id) || { count: 0, revenue: 0 };
      const effectiveStatus = getEffectiveSubscriptionStatus(sub);

      records.push({
        id: gym.id,
        gym_name: gym.gym_name,
        address: gym.address || 'Address Not Provided',
        phone: gym.phone || owner?.phone || '',
        currency_symbol: gym.currency_symbol || '₹',
        created_at: gym.created_at,
        gym,
        owner: {
          id: gym.owner_id,
          owner_name: owner?.owner_name || 'Gym Owner',
          email: owner?.email || '',
          phone: owner?.phone || gym.phone || ''
        },
        subscription: sub,
        effectiveStatus,
        memberCount: counts.total,
        activeMemberCount: counts.active,
        total_members: counts.total,
        active_members: counts.active,
        total_payments: paymentStats.count,
        total_revenue: paymentStats.revenue
      });
    });

    // Step B: Process any registered gym owners from profiles who don't have a gym record yet
    ownerProfiles.forEach((owner) => {
      const existingGyms = gymsByOwnerId.get(owner.id);
      if (!existingGyms || existingGyms.length === 0) {
        const syntheticGym = {
          id: owner.id,
          owner_id: owner.id,
          gym_name: `${owner.owner_name}'s Gym`,
          address: 'Registration Completed',
          phone: owner.phone || '',
          currency_symbol: '₹',
          expiry_alert_days: 7,
          terms_note: '',
          invoice_prefix: 'GYM',
          created_at: owner.created_at,
          updated_at: owner.updated_at
        };
        const sub = subMap.get(owner.id) || null;
        const effectiveStatus = getEffectiveSubscriptionStatus(sub);

        records.push({
          id: owner.id,
          gym_name: syntheticGym.gym_name,
          address: syntheticGym.address,
          phone: owner.phone || '',
          currency_symbol: '₹',
          created_at: owner.created_at,
          gym: syntheticGym,
          owner: {
            id: owner.id,
            owner_name: owner.owner_name,
            email: owner.email,
            phone: owner.phone || ''
          },
          subscription: sub,
          effectiveStatus,
          memberCount: 0,
          activeMemberCount: 0,
          total_members: 0,
          active_members: 0,
          total_payments: 0,
          total_revenue: 0
        });
      }
    });

    return records;
  },

  /**
   * Paginated Gym Query with search, status filtering, and sorting.
   */
  async fetchGymsPaginated(params: {
    page: number;
    pageSize: number;
    search?: string;
    statusFilter?: string;
    sortBy?: 'created_at' | 'gym_name';
    sortOrder?: 'asc' | 'desc';
  }): Promise<PaginatedResult<AdminGymRecord>> {
    const {
      page = 1,
      pageSize = 10,
      search = '',
      statusFilter = 'all',
      sortBy = 'created_at',
      sortOrder = 'desc'
    } = params;

    const dedupeKey = `admin:gyms:${page}:${pageSize}:${search.trim()}:${statusFilter}:${sortBy}:${sortOrder}`;

    return adminReadDeduplicator.run(dedupeKey, async () => {
      requireSupabaseConfigured();

      // Primary: True server-side pagination, search, filter & lateral counts via PostgreSQL RPC
      const { data: rpcRes, error: rpcErr } = await supabase.rpc('admin_get_gyms_paginated', {
        p_page: page,
        p_page_size: pageSize,
        p_search: search.trim(),
        p_status_filter: statusFilter,
        p_sort_by: sortBy,
        p_sort_order: sortOrder
      });

      if (!rpcErr && rpcRes && Array.isArray(rpcRes.data)) {
        return {
          data: rpcRes.data as AdminGymRecord[],
          total: Number(rpcRes.total) || 0,
          page: Number(rpcRes.page) || page,
          pageSize: Number(rpcRes.pageSize) || pageSize,
          totalPages: Number(rpcRes.totalPages) || 1
        };
      }

      if (rpcErr && !isMissingRpcError(rpcErr)) {
        throw rpcErr;
      }

      // Backward-compatible fallback if updated schema.sql RPC has not been applied yet
      const allRecords = await this.fetchAllAdminGymRecords();
      let filtered = allRecords;

      if (search && search.trim()) {
        const q = search.trim().toLowerCase();
        filtered = filtered.filter(
          (r) =>
            r.gym_name.toLowerCase().includes(q) ||
            r.owner.owner_name.toLowerCase().includes(q) ||
            r.owner.email.toLowerCase().includes(q) ||
            (r.phone || '').toLowerCase().includes(q) ||
            (r.address || '').toLowerCase().includes(q)
        );
      }

      if (statusFilter && statusFilter !== 'all') {
        filtered = filtered.filter((r) => r.effectiveStatus === statusFilter);
      }

      filtered.sort((a, b) => {
        if (sortBy === 'gym_name') {
          return sortOrder === 'asc'
            ? a.gym_name.localeCompare(b.gym_name)
            : b.gym_name.localeCompare(a.gym_name);
        }
        const dateA = new Date(a.created_at).getTime();
        const dateB = new Date(b.created_at).getTime();
        return sortOrder === 'asc' ? dateA - dateB : dateB - dateA;
      });

      const total = filtered.length;
      const totalPages = Math.max(1, Math.ceil(total / pageSize));
      const from = (page - 1) * pageSize;
      const to = from + pageSize;
      const pagedData = filtered.slice(from, to);

      return {
        data: pagedData,
        total,
        page,
        pageSize,
        totalPages
      };
    });
  },

  /**
   * Admin Subscription Actions: Activate, Extend, Suspend, Expire
   * Automatically creates an in-app notification and sends a real WhatsApp message.
   */
  async updateGymSubscription(params: {
    gymId: string;
    gymName: string;
    ownerName: string;
    ownerPhone: string;
    action: 'activate' | 'extend' | 'suspend' | 'expire';
    endDate?: string;
    durationLabel?: string;
    notes?: string;
  }): Promise<{ success: boolean; error?: string; whatsappResult?: WhatsAppNotificationResult }> {
    const { gymId, gymName, ownerName, ownerPhone, action, endDate, durationLabel = '30 Days', notes } = params;

    let targetEndDate: string | null = null;
    let newStatus: GymStaxSubscriptionStatus;
    let whatsappResult: WhatsAppNotificationResult | undefined;

    if (!isSupabaseConfigured()) {
      return {
        success: false,
        error: getSupabaseConfigIssue() || 'Supabase is not configured. Please check your .env settings.'
      };
    }

    try {
      // 0. Ensure gym row exists before inserting subscription to prevent foreign key constraint violation
      const { data: gymRow, error: gymLookupErr } = await supabase
        .from('gyms')
        .select('id')
        .eq('id', gymId)
        .maybeSingle();

      if (gymLookupErr) throw gymLookupErr;

      if (!gymRow) {
        const { error: gymInsErr } = await supabase.from('gyms').insert({
          id: gymId,
          owner_id: gymId,
          gym_name: gymName || 'Gym',
          phone: ownerPhone || '',
          address: 'Registration Completed'
        });
        if (gymInsErr) throw gymInsErr;
      }

      // 1. Fetch current subscription
      const { data: existingSub, error: subFetchErr } = await supabase
        .from('gymstax_subscriptions')
        .select('*')
        .eq('gym_id', gymId)
        .maybeSingle();

      if (subFetchErr) throw subFetchErr;

      let newStart = existingSub?.subscription_started_at || new Date().toISOString();

      if (action === 'activate') {
        newStatus = 'active';
        targetEndDate = endDate || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
      } else if (action === 'extend') {
        newStatus = 'active';
        const baseTime = existingSub?.subscription_ends_at
          ? new Date(existingSub.subscription_ends_at).getTime()
          : Date.now();
        targetEndDate = endDate || new Date(baseTime + 30 * 24 * 60 * 60 * 1000).toISOString();
      } else if (action === 'suspend') {
        newStatus = 'suspended';
        targetEndDate = existingSub?.subscription_ends_at || null;
      } else if (action === 'expire') {
        newStatus = 'expired';
        targetEndDate = new Date().toISOString();
      } else {
        return { success: false, error: 'Invalid action' };
      }

      const payload = {
        gym_id: gymId,
        status: newStatus,
        subscription_started_at: newStart,
        subscription_ends_at: targetEndDate,
        notes: notes !== undefined ? notes : existingSub?.notes || null,
        updated_at: new Date().toISOString()
      };

      if (existingSub) {
        const { error: updateError } = await supabase
          .from('gymstax_subscriptions')
          .update(payload)
          .eq('gym_id', gymId);
        if (updateError) throw updateError;
      } else {
        const { error: insertError } = await supabase
          .from('gymstax_subscriptions')
          .insert({
            id: generateUUID(),
            ...payload,
            trial_started_at: new Date().toISOString(),
            trial_ends_at: new Date().toISOString()
          });
        if (insertError) throw insertError;
      }

      // 2. If Activated or Extended, generate an In-App Renewal Notification
      if (action === 'activate' || action === 'extend') {
        const { error: notifErr } = await supabase.from('gymstax_notifications').insert({
          gym_id: gymId,
          title: 'GymStax Subscription Renewed!',
          message: `Your GymStax platform subscription for "${gymName}" is now active until ${new Date(targetEndDate!).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}. Support: 8816925215.`,
          type: 'renewal',
          metadata: {
            action,
            duration: durationLabel,
            new_expiry: targetEndDate,
            notes
          },
          created_at: new Date().toISOString()
        });
        if (notifErr) {
          console.warn('In-app renewal notification insert notice:', notifErr.message);
        }

        // 3. Dispatch WhatsApp Notification
        if (ownerPhone) {
          whatsappResult = await whatsappService.notifySubscriptionRenewed({
            ownerPhone,
            ownerName,
            gymName,
            newExpiryDate: targetEndDate!,
            durationLabel,
            notes
          });
        }
      }

      return { success: true, whatsappResult };
    } catch (err: any) {
      return { success: false, error: getUserFriendlyErrorMessage(err, 'Failed to update subscription.') };
    }
  },

  /**
   * Fetch All Gym Owners matching filters without pagination limits (for export).
   */
  async fetchAllGymOwnersForExport(
    search = '',
    statusFilter = 'all'
  ): Promise<AdminGymRecord[]> {
    const allRecords = await this.fetchAllAdminGymRecords();
    let filtered = allRecords;

    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      filtered = filtered.filter((r) =>
        r.gym_name.toLowerCase().includes(q) ||
        r.owner.owner_name.toLowerCase().includes(q) ||
        r.owner.email.toLowerCase().includes(q) ||
        (r.phone || '').toLowerCase().includes(q) ||
        (r.address || '').toLowerCase().includes(q)
      );
    }

    if (statusFilter && statusFilter !== 'all') {
      filtered = filtered.filter((r) => r.effectiveStatus === statusFilter);
    }

    return filtered;
  },

  /**
   * Export Gym Owners CSV based on current active search and status filter.
   */
  async exportFilteredGymsCSV(params: {
    search?: string;
    statusFilter?: string;
  }): Promise<{ count: number; filename: string }> {
    const records = await this.fetchAllGymOwnersForExport(params.search, params.statusFilter);
    const today = new Date().toISOString().split('T')[0];
    const filename = `gymstax-gym-owners-${today}.csv`;

    const headers = [
      'Name',
      'Phone',
      'Gym Name',
      'Email',
      'Subscription Status',
      'Joining Date',
      'Subscription Start Date',
      'Subscription Expiry Date'
    ];

    const rows: string[] = [headers.map(escapeCsvCell).join(',')];

    for (const r of records) {
      const isTrial = r.effectiveStatus === 'trial';
      const startDate = isTrial ? r.subscription?.trial_started_at : r.subscription?.subscription_started_at;
      const expiryDate = isTrial ? r.subscription?.trial_ends_at : r.subscription?.subscription_ends_at;

      const formatIso = (dateStr?: string | null) => {
        if (!dateStr) return '';
        try {
          return new Date(dateStr).toISOString().split('T')[0];
        } catch {
          return dateStr;
        }
      };

      const row = [
        r.owner.owner_name,
        r.owner.phone || r.phone || '',
        r.gym_name,
        r.owner.email || '',
        r.effectiveStatus.toUpperCase(),
        formatIso(r.created_at),
        formatIso(startDate || r.created_at),
        formatIso(expiryDate)
      ];
      rows.push(row.map(escapeCsvCell).join(','));
    }

    const csvContent = '\uFEFF' + rows.join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    return { count: records.length, filename };
  },

  /**
   * Admin Send In-App Notifications (Specific Gym Owner or Broadcast to All).
   * Reports success ONLY after Supabase confirms actual notification row insertion,
   * prevents duplicate rapid sends, and writes separate audit history logs.
   */
  async sendAdminNotification(params: {
    target: 'all' | 'single';
    gymId?: string;
    title: string;
    message: string;
    type?: 'broadcast' | 'system' | 'expiry';
  }): Promise<{ success: boolean; count: number; logId?: string; duplicate?: boolean; error?: string }> {
    const cleanTitle = sanitizeText(params.title, 140);
    const cleanMessage = sanitizeText(params.message, 2000);
    const { target, gymId, type = 'broadcast' } = params;

    if (!cleanTitle || !cleanMessage) {
      return { success: false, count: 0, error: 'Title and message cannot be empty.' };
    }

    if (target === 'single' && !gymId) {
      return { success: false, count: 0, error: 'Please select a target gym owner.' };
    }

    if (!isSupabaseConfigured()) {
      return {
        success: false,
        count: 0,
        error: getSupabaseConfigIssue() || 'Supabase is not configured. Please check your .env settings.'
      };
    }

    const dedupeSig = `${target}:${gymId || 'all'}:${type}:${cleanTitle}:${cleanMessage}`;
    const recent = recentBroadcastSignatures.get(dedupeSig);
    if (recent && Date.now() - recent.timestamp < 8000) {
      return {
        success: true,
        count: recent.count,
        logId: recent.logId,
        duplicate: true
      };
    }

    return notificationSendDeduplicator.run(`send:${dedupeSig}`, async () => {
      // 1. Try transactional SECURITY DEFINER RPC first
      const { data: rpcData, error: rpcError } = await supabase.rpc('admin_send_notification_v2', {
        p_target: target,
        p_gym_id: gymId || null,
        p_title: cleanTitle,
        p_message: cleanMessage,
        p_type: type
      });

      if (!rpcError && rpcData?.success) {
        const confirmedCount = Number(rpcData.count) || 0;
        if (confirmedCount <= 0) {
          return {
            success: false,
            count: 0,
            error: 'No target gym notifications were inserted in Supabase.'
          };
        }
        recentBroadcastSignatures.set(dedupeSig, {
          timestamp: Date.now(),
          count: confirmedCount,
          logId: rpcData.log_id
        });
        return {
          success: true,
          count: confirmedCount,
          logId: rpcData.log_id,
          duplicate: Boolean(rpcData.duplicate)
        };
      }

      if (rpcError && !isMissingRpcError(rpcError)) {
        return {
          success: false,
          count: 0,
          error: getUserFriendlyErrorMessage(rpcError, 'Failed to send notification.')
        };
      }

      // 2. Fallback to atomic-verified direct table inserts only when RPC is missing
      const logId = generateUUID();
      const nowIso = new Date().toISOString();
      let logCreated = false;

      const rollbackOrphanLog = async () => {
        if (!logCreated) return;
        await supabase.from('gymstax_admin_broadcast_logs').delete().eq('id', logId).then(() => {}, () => {});
      };

      try {
        if (target === 'all') {
          const { data: gyms, error: gymsErr } = await supabase.from('gyms').select('id');
          if (gymsErr) throw gymsErr;

          const targetGyms = gyms || [];
          if (targetGyms.length === 0) {
            return {
              success: false,
              count: 0,
              error: 'No registered gyms exist to receive this broadcast.'
            };
          }

          const { error: logErr } = await supabase.from('gymstax_admin_broadcast_logs').insert({
            id: logId,
            target: 'all',
            gym_name: 'All Gym Owners',
            owner_name: 'All Owners',
            title: cleanTitle,
            message: cleanMessage,
            type,
            recipient_count: targetGyms.length,
            created_at: nowIso,
            updated_at: nowIso
          });
          if (logErr) throw logErr;
          logCreated = true;

          const rows = targetGyms.map((g) => ({
            gym_id: g.id,
            title: cleanTitle,
            message: cleanMessage,
            type,
            metadata: { broadcast_id: logId, broadcast: true, sent_by: 'platform_admin' },
            created_at: nowIso
          }));

          const { data: insertedRows, error: notifInsErr } = await supabase
            .from('gymstax_notifications')
            .insert(rows)
            .select('id');

          if (notifInsErr || !insertedRows || insertedRows.length === 0) {
            await rollbackOrphanLog();
            throw notifInsErr || new Error('Supabase did not confirm insertion of broadcast notifications.');
          }

          recentBroadcastSignatures.set(dedupeSig, {
            timestamp: Date.now(),
            count: insertedRows.length,
            logId
          });
          return { success: true, count: insertedRows.length, logId };
        } else {
          // Single gym delivery: resolve gym by primary id OR owner_id
          let { data: gymData, error: gymLookupErr } = await supabase
            .from('gyms')
            .select('id, gym_name, owner_id')
            .or(`id.eq.${gymId},owner_id.eq.${gymId}`)
            .limit(1)
            .maybeSingle();

          if (gymLookupErr) throw gymLookupErr;

          if (!gymData) {
            const { data: prof } = await supabase
              .from('profiles')
              .select('id, owner_name, phone, role')
              .eq('id', gymId)
              .maybeSingle();

            if (prof && prof.role === 'gym_owner') {
              const { data: createdGym, error: createGymErr } = await supabase
                .from('gyms')
                .insert({
                  id: prof.id,
                  owner_id: prof.id,
                  gym_name: `${prof.owner_name || 'Gym Owner'}'s Gym`,
                  phone: prof.phone || '',
                  address: ''
                })
                .select('id, gym_name, owner_id')
                .single();
              if (createGymErr) throw createGymErr;
              gymData = createdGym;
            }
          }

          if (!gymData?.id) {
            return {
              success: false,
              count: 0,
              error: 'Selected gym owner record does not exist in database.'
            };
          }

          let ownerName = 'Gym Owner';
          if (gymData.owner_id) {
            const { data: p, error: pErr } = await supabase
              .from('profiles')
              .select('owner_name')
              .eq('id', gymData.owner_id)
              .maybeSingle();
            if (pErr) throw pErr;
            if (p?.owner_name) ownerName = p.owner_name;
          }

          const { error: logErr } = await supabase.from('gymstax_admin_broadcast_logs').insert({
            id: logId,
            target: 'single',
            gym_id: gymData.id,
            gym_name: gymData.gym_name || 'Gym',
            owner_name: ownerName,
            title: cleanTitle,
            message: cleanMessage,
            type,
            recipient_count: 1,
            created_at: nowIso,
            updated_at: nowIso
          });
          if (logErr) throw logErr;
          logCreated = true;

          const { data: insertedRow, error: notifInsErr } = await supabase
            .from('gymstax_notifications')
            .insert({
              gym_id: gymData.id,
              title: cleanTitle,
              message: cleanMessage,
              type,
              metadata: { broadcast_id: logId, broadcast: false, sent_by: 'platform_admin' },
              created_at: nowIso
            })
            .select('id');

          if (notifInsErr || !insertedRow || insertedRow.length === 0) {
            await rollbackOrphanLog();
            throw notifInsErr || new Error('Supabase did not confirm insertion of the gym notification.');
          }

          recentBroadcastSignatures.set(dedupeSig, {
            timestamp: Date.now(),
            count: 1,
            logId
          });
          return { success: true, count: 1, logId };
        }
      } catch (err: any) {
        await rollbackOrphanLog();
        return {
          success: false,
          count: 0,
          error: getUserFriendlyErrorMessage(err, 'Failed to send notification.')
        };
      }
    });
  },

  /**
   * Fetch Paginated Broadcast Logs sent across the platform.
   */
  async fetchAdminBroadcastLogsPaginated(params: {
    page: number;
    pageSize: number;
    targetFilter?: 'all' | 'broadcast' | 'single';
    search?: string;
  }): Promise<PaginatedResult<AdminBroadcastLog>> {
    requireSupabaseConfigured();
    const { page = 1, pageSize = 10, targetFilter = 'all', search = '' } = params;
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;
    const cleanSearch = search.replace(/[,()]/g, ' ').trim();

    let query = supabase
      .from('gymstax_admin_broadcast_logs')
      .select('*', { count: 'exact' })
      .order('created_at', { ascending: false });

    if (targetFilter === 'broadcast') {
      query = query.eq('target', 'all');
    } else if (targetFilter === 'single') {
      query = query.eq('target', 'single');
    }

    if (cleanSearch) {
      query = query.or(
        `title.ilike.%${cleanSearch}%,message.ilike.%${cleanSearch}%,gym_name.ilike.%${cleanSearch}%,owner_name.ilike.%${cleanSearch}%`
      );
    }

    const { data, count, error } = await query.range(from, to);

    if (!error && data !== null) {
      const total = count || 0;
      return {
        data: data as AdminBroadcastLog[],
        total,
        page,
        pageSize,
        totalPages: Math.max(1, Math.ceil(total / pageSize))
      };
    }

    // Fallback to notifications table only if broadcast_logs table is absent
    if (error && !String(error.message || '').includes('does not exist') && !String(error.message || '').includes('Could not find the table')) {
      throw new Error(getUserFriendlyErrorMessage(error, 'Failed to load notification history.'));
    }

    const { data: rawNotifs, count: notifCount, error: notifErr } = await supabase
      .from('gymstax_notifications')
      .select('*, gyms(gym_name)', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(from, to);

    if (notifErr) {
      throw new Error(getUserFriendlyErrorMessage(notifErr, 'Failed to load notifications.'));
    }

    const total = notifCount || 0;
    const formatted: AdminBroadcastLog[] = (rawNotifs || []).map((n: any) => ({
      id: n.id,
      target: n.metadata?.broadcast ? 'all' : 'single',
      gym_id: n.gym_id,
      gym_name: n.metadata?.broadcast ? 'All Gym Owners' : (n.gyms?.gym_name || 'Gym'),
      owner_name: n.metadata?.broadcast ? 'All Owners' : 'Gym Owner',
      title: n.title,
      message: n.message,
      type: n.type || 'broadcast',
      recipient_count: 1,
      created_at: n.created_at,
      updated_at: n.updated_at || n.created_at,
      is_edited: !!n.metadata?.is_edited
    }));

    return {
      data: formatted,
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize))
    };
  },

  /**
   * Edit Notification Title & Message in History without corrupting audit logs
   */
  async updateBroadcastLog(id: string, title: string, message: string): Promise<boolean> {
    requireSupabaseConfigured();
    const cleanTitle = title.trim();
    const cleanMessage = message.trim();
    if (!cleanTitle || !cleanMessage) return false;

    const { error: logErr } = await supabase
      .from('gymstax_admin_broadcast_logs')
      .update({
        title: cleanTitle,
        message: cleanMessage,
        is_edited: true,
        updated_at: new Date().toISOString()
      })
      .eq('id', id);

    if (logErr) {
      throw new Error(getUserFriendlyErrorMessage(logErr, 'Failed to update notification.'));
    }

    const { error: notifErr } = await supabase
      .from('gymstax_notifications')
      .update({
        title: cleanTitle,
        message: cleanMessage
      })
      .filter('metadata->>broadcast_id', 'eq', id);

    if (notifErr) {
      throw new Error(getUserFriendlyErrorMessage(notifErr, 'Failed to update delivered notifications.'));
    }

    return true;
  },

  /**
   * Delete Notification from History with Confirmation
   */
  async deleteBroadcastLog(id: string): Promise<boolean> {
    requireSupabaseConfigured();

    const { error: logErr } = await supabase
      .from('gymstax_admin_broadcast_logs')
      .delete()
      .eq('id', id);

    if (logErr) {
      throw new Error(getUserFriendlyErrorMessage(logErr, 'Failed to delete notification.'));
    }

    const { error: notifErr } = await supabase
      .from('gymstax_notifications')
      .delete()
      .filter('metadata->>broadcast_id', 'eq', id);

    if (notifErr) {
      throw new Error(getUserFriendlyErrorMessage(notifErr, 'Failed to remove delivered notifications.'));
    }

    return true;
  },

  /**
   * Legacy fetch notifications helper.
   */
  async fetchAdminNotificationsPaginated(params: {
    page: number;
    pageSize: number;
  }): Promise<PaginatedResult<GymStaxNotification & { gym_name?: string }>> {
    requireSupabaseConfigured();
    const { page = 1, pageSize = 10 } = params;
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    const { data, count, error } = await supabase
      .from('gymstax_notifications')
      .select('*, gyms(gym_name)', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(from, to);

    if (error) {
      throw new Error(getUserFriendlyErrorMessage(error, 'Failed to load notifications.'));
    }

    const total = count || 0;
    const formatted = (data || []).map((n: any) => ({
      ...n,
      gym_name: n.gyms?.gym_name || 'Gym'
    }));

    return {
      data: formatted,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize)
    };
  },

  /**
   * Run automated expiry reminder generator for subscriptions ending within 5-6 days.
   */
  async triggerAutomatedExpiryReminders(): Promise<number> {
    if (!isSupabaseConfigured()) return 0;
    try {
      const { data, error } = await supabase.rpc('generate_subscription_expiry_reminders');
      if (error) {
        console.warn('generate_subscription_expiry_reminders notice:', error.message);
        return 0;
      }
      return Number(data) || 0;
    } catch (err) {
      console.warn('Failed to trigger automated expiry reminders:', err);
      return 0;
    }
  },

  /**
   * Fetch Paginated Administrative & Financial Audit Logs.
   */
  async fetchAuditLogsPaginated(params: {
    page: number;
    pageSize: number;
  }): Promise<PaginatedResult<AuditLogEntry>> {
    requireSupabaseConfigured();
    const { page = 1, pageSize = 15 } = params;
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    const { data, count, error } = await supabase
      .from('audit_logs')
      .select('id, actor_id, actor_role, gym_id, action, entity_type, entity_id, details, created_at', {
        count: 'exact'
      })
      .order('created_at', { ascending: false })
      .range(from, to);

    if (error) {
      if (String(error.message || '').toLowerCase().includes('does not exist') || String(error.code || '') === '42P01') {
        return { data: [], total: 0, page, pageSize, totalPages: 1 };
      }
      throw new Error(getUserFriendlyErrorMessage(error, 'Failed to load audit logs.'));
    }

    const total = count || 0;
    return {
      data: (data as AuditLogEntry[]) || [],
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize))
    };
  }
};
