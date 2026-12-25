import React, { useState, useEffect, useCallback } from 'react';
import { useAdminAuth } from '../../context/AdminAuthContext';
import { adminService, AuditLogEntry } from '../../services/adminService';
import {
  AdminGymRecord,
  AdminStats,
  GymStaxSubscriptionStatus,
  AdminBroadcastLog
} from '../../types';
import { formatSubscriptionDate } from '../../utils/subscription';
import { WhatsAppNotificationResult } from '../../services/whatsappService';
import { getUserFriendlyErrorMessage } from '../../utils/errorHandler';
import { useDebounce } from '../../hooks/useDebounce';
import { useAccessibleModal } from '../../hooks/useAccessibleModal';
import { checkSystemReadiness } from '../../lib/supabase';
import { getObservabilitySnapshot } from '../../utils/logger';
import { tenantCache } from '../../services/cache/cacheAdapter';
import { AdminStatsCards, FilterStatus } from './components/AdminStatsCards';
import { AdminGymsSection } from './components/AdminGymsSection';
import { AdminGymManageModal } from './components/AdminGymManageModal';
import {
  AdminNotificationComposer,
  NotificationDeliveryReceipt
} from './components/AdminNotificationComposer';
import { AdminNotificationHistory } from './components/AdminNotificationHistory';
import { AdminAuditLogsSection } from './components/AdminAuditLogsSection';
import {
  ShieldCheck,
  ShieldAlert,
  Activity,
  LogOut,
  RefreshCw,
  Building2,
  Clock,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  X,
  Send,
  Bell,
  Loader2,
  Check,
  Edit3,
  Trash2,
  ChevronDown,
  ChevronUp
} from 'lucide-react';

type AdminTab = 'gyms' | 'notifications' | 'history' | 'audit';

export const AdminDashboardView: React.FC = () => {
  const {
    adminUser,
    adminLogout,
    isAdminAuthenticated,
    inactivityWarning,
    inactivitySecondsLeft,
    resetInactivityTimer
  } = useAdminAuth();

  useEffect(() => {
    if (!isAdminAuthenticated || adminUser?.role !== 'platform_admin') {
      if (typeof window !== 'undefined' && window.location.pathname !== '/admin/login') {
        window.history.replaceState(null, '', '/admin/login');
      }
    }
  }, [isAdminAuthenticated, adminUser]);

  const [activeTab, setActiveTab] = useState<AdminTab>('gyms');

  // Platform Stats
  const [stats, setStats] = useState<AdminStats>({
    total_gyms: 0,
    active_gyms: 0,
    trial_gyms: 0,
    expired_gyms: 0,
    suspended_gyms: 0,
    total_members: 0,
    total_revenue: 0,
    totalGyms: 0,
    activeGyms: 0,
    trialGyms: 0,
    expiredGyms: 0,
    suspendedGyms: 0,
    totalMembers: 0,
    totalRevenue: 0
  });
  const [statsLoading, setStatsLoading] = useState<boolean>(true);

  // Gyms Directory
  const [gyms, setGyms] = useState<AdminGymRecord[]>([]);
  const [gymsLoading, setGymsLoading] = useState<boolean>(true);
  const [gymsError, setGymsError] = useState<string | null>(null);
  const [gymPage, setGymPage] = useState<number>(1);
  const [gymTotalPages, setGymTotalPages] = useState<number>(1);
  const [gymTotalRecords, setGymTotalRecords] = useState<number>(0);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const debouncedSearch = useDebounce(searchQuery, 300);
  const [statusFilter, setStatusFilter] = useState<FilterStatus>('all');
  const [sortBy, setSortBy] = useState<'created_at' | 'gym_name'>('created_at');
  const pageSize = 10;

  // CSV Export
  const [exportingCsv, setExportingCsv] = useState<boolean>(false);

  // Notification History
  const [notifHistory, setNotifHistory] = useState<AdminBroadcastLog[]>([]);
  const [notifLoading, setNotifLoading] = useState<boolean>(false);
  const [notifError, setNotifError] = useState<string | null>(null);
  const [notifPage, setNotifPage] = useState<number>(1);
  const [notifTotalPages, setNotifTotalPages] = useState<number>(1);
  const [notifTotalRecords, setNotifTotalRecords] = useState<number>(0);
  const [historyTargetFilter, setHistoryTargetFilter] = useState<'all' | 'broadcast' | 'single'>('all');
  const [historySearch, setHistorySearch] = useState<string>('');
  const debouncedHistorySearch = useDebounce(historySearch, 300);

  // Notification Edit & Delete Modals
  const [editingNotif, setEditingNotif] = useState<AdminBroadcastLog | null>(null);
  const [editTitle, setEditTitle] = useState<string>('');
  const [editMessage, setEditMessage] = useState<string>('');
  const [editSaving, setEditSaving] = useState<boolean>(false);
  const [deletingNotifId, setDeletingNotifId] = useState<string | null>(null);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState<boolean>(false);
  const [deleteDeleting, setDeleteDeleting] = useState<boolean>(false);

  // Audit Logs
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [auditLoading, setAuditLoading] = useState<boolean>(false);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [auditPage, setAuditPage] = useState<number>(1);
  const [auditTotalPages, setAuditTotalPages] = useState<number>(1);
  const [auditTotalRecords, setAuditTotalRecords] = useState<number>(0);

  // System Readiness & Telemetry
  const [systemHealth, setSystemHealth] = useState<{
    configured: boolean;
    authHealthy: boolean;
    latencyMs: number | null;
    circuitState: string;
    detail: string;
  } | null>(null);
  const [telemetryTick, setTelemetryTick] = useState<number>(0);
  const [showTelemetryDetails, setShowTelemetryDetails] = useState<boolean>(false);

  // Send Notification Composer State
  const [notifTarget, setNotifTarget] = useState<'all' | 'single'>('all');
  const [notifGymId, setNotifGymId] = useState<string>('');
  const [notifType, setNotifType] = useState<'broadcast' | 'system' | 'expiry'>('broadcast');
  const [notifTitle, setNotifTitle] = useState<string>('');
  const [notifMessage, setNotifMessage] = useState<string>('');
  const [notifSending, setNotifSending] = useState<boolean>(false);
  const [notifDeliveryError, setNotifDeliveryError] = useState<string | null>(null);
  const [lastDeliveryReceipt, setLastDeliveryReceipt] = useState<NotificationDeliveryReceipt | null>(null);
  const [allGymsList, setAllGymsList] = useState<{ id: string; gym_name: string; owner_name: string; phone?: string }[]>([]);

  // Manage Gym Modal State
  const [selectedGym, setSelectedGym] = useState<AdminGymRecord | null>(null);
  const [modalAction, setModalAction] = useState<'activate' | 'extend' | 'suspend' | 'expire' | null>(null);
  const [actionDurationDays, setActionDurationDays] = useState<number>(30);
  const [customEndDate, setCustomEndDate] = useState<string>('');
  const [adminNotes, setAdminNotes] = useState<string>('');
  const [actionLoading, setActionLoading] = useState<boolean>(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [whatsAppPrompt, setWhatsAppPrompt] = useState<WhatsAppNotificationResult | null>(null);

  const [toastMessage, setToastMessage] = useState<{ text: string; tone: 'success' | 'error' } | null>(null);

  const showToast = useCallback((text: string, tone: 'success' | 'error' = 'success') => {
    setToastMessage({ text, tone });
    setTimeout(() => setToastMessage(null), 4500);
  }, []);

  useAccessibleModal(!!editingNotif && !editSaving, () => setEditingNotif(null));
  useAccessibleModal(deleteConfirmOpen && !deleteDeleting, () => {
    setDeleteConfirmOpen(false);
    setDeletingNotifId(null);
  });

  const loadStats = useCallback(async () => {
    setStatsLoading(true);
    try {
      const s = await adminService.fetchAdminDashboardStats();
      setStats(s);
    } catch (err) {
      console.error('Failed to load stats:', err);
    } finally {
      setStatsLoading(false);
    }
  }, []);

  const loadGyms = useCallback(async () => {
    setGymsLoading(true);
    setGymsError(null);
    try {
      const res = await adminService.fetchGymsPaginated({
        page: gymPage,
        pageSize,
        search: debouncedSearch,
        statusFilter,
        sortBy
      });
      setGyms(res.data);
      setGymTotalRecords(res.total);
      setGymTotalPages(res.totalPages || 1);
      setTelemetryTick((t) => t + 1);
    } catch (err: any) {
      const msg = getUserFriendlyErrorMessage(err, 'Unable to load gym owners data. Please try again.');
      setGymsError(msg);
      showToast(msg, 'error');
    } finally {
      setGymsLoading(false);
    }
  }, [gymPage, debouncedSearch, statusFilter, sortBy, showToast]);

  const loadHealthStatus = useCallback(async () => {
    try {
      const health = await checkSystemReadiness();
      setSystemHealth(health);
      setTelemetryTick((t) => t + 1);
    } catch {
      // Non-fatal
    }
  }, []);

  const loadNotifHistory = useCallback(async () => {
    setNotifLoading(true);
    setNotifError(null);
    try {
      const res = await adminService.fetchAdminBroadcastLogsPaginated({
        page: notifPage,
        pageSize,
        targetFilter: historyTargetFilter,
        search: debouncedHistorySearch
      });
      setNotifHistory(res.data);
      setNotifTotalRecords(res.total);
      setNotifTotalPages(res.totalPages || 1);
    } catch (err: any) {
      const msg = getUserFriendlyErrorMessage(err, 'Failed to load notification history.');
      setNotifError(msg);
    } finally {
      setNotifLoading(false);
    }
  }, [notifPage, historyTargetFilter, debouncedHistorySearch]);

  const loadAuditLogs = useCallback(async () => {
    setAuditLoading(true);
    setAuditError(null);
    try {
      const res = await adminService.fetchAuditLogsPaginated({
        page: auditPage,
        pageSize: 15
      });
      setAuditLogs(res.data);
      setAuditTotalRecords(res.total);
      setAuditTotalPages(res.totalPages || 1);
    } catch (err: any) {
      const msg = getUserFriendlyErrorMessage(err, 'Failed to load audit logs.');
      setAuditError(msg);
      showToast(msg, 'error');
    } finally {
      setAuditLoading(false);
    }
  }, [auditPage, showToast]);

  useEffect(() => {
    void loadStats();
    void loadHealthStatus();
    void adminService.triggerAutomatedExpiryReminders().catch(() => {});
  }, [loadStats, loadHealthStatus]);

  useEffect(() => {
    void loadGyms();
  }, [loadGyms]);

  useEffect(() => {
    if (activeTab === 'notifications' && allGymsList.length === 0) {
      adminService
        .fetchAllGymOwnersForExport()
        .then((all) => {
          setAllGymsList(
            all.map((g) => ({
              id: g.id,
              gym_name: g.gym_name,
              owner_name: g.owner.owner_name,
              phone: g.phone || g.owner.phone
            }))
          );
        })
        .catch(() => {});
    }
  }, [activeTab, allGymsList.length]);

  useEffect(() => {
    if (activeTab === 'history') {
      void loadNotifHistory();
    }
  }, [activeTab, loadNotifHistory]);

  useEffect(() => {
    if (activeTab === 'audit') {
      void loadAuditLogs();
    }
  }, [activeTab, loadAuditLogs]);

  const handleExportCSV = async () => {
    try {
      setExportingCsv(true);
      const res = await adminService.exportFilteredGymsCSV({
        search: searchQuery,
        statusFilter
      });
      showToast(`Exported ${res.count} gym owner(s) to ${res.filename}`);
    } catch (err: any) {
      showToast(getUserFriendlyErrorMessage(err, 'Failed to export CSV. Please try again.'), 'error');
    } finally {
      setExportingCsv(false);
    }
  };

  const handleOpenGymManage = (gym: AdminGymRecord) => {
    setSelectedGym(gym);
    setModalAction(null);
    setActionDurationDays(30);
    setCustomEndDate('');
    setAdminNotes(gym.subscription?.notes || '');
    setActionError(null);
    setWhatsAppPrompt(null);
  };

  const handleExecuteAction = async () => {
    if (!selectedGym || !modalAction) return;

    setActionLoading(true);
    setActionError(null);

    let targetEndDate: string | undefined;
    let durationLabel = `${actionDurationDays} Days`;

    if (modalAction === 'activate') {
      if (customEndDate) {
        targetEndDate = new Date(customEndDate).toISOString();
        durationLabel = `Custom Date (${formatSubscriptionDate(targetEndDate)})`;
      } else {
        targetEndDate = new Date(Date.now() + actionDurationDays * 24 * 60 * 60 * 1000).toISOString();
        durationLabel =
          actionDurationDays === 30
            ? '1 Month'
            : actionDurationDays === 90
            ? '3 Months'
            : actionDurationDays === 180
            ? '6 Months'
            : actionDurationDays === 365
            ? '1 Year'
            : `${actionDurationDays} Days`;
      }
    } else if (modalAction === 'extend') {
      const baseDate = selectedGym.subscription?.subscription_ends_at
        ? new Date(selectedGym.subscription.subscription_ends_at).getTime()
        : Date.now();
      targetEndDate = new Date(baseDate + actionDurationDays * 24 * 60 * 60 * 1000).toISOString();
      durationLabel = `+${actionDurationDays} Days Extension`;
    }

    const result = await adminService.updateGymSubscription({
      gymId: selectedGym.id,
      gymName: selectedGym.gym_name,
      ownerName: selectedGym.owner.owner_name,
      ownerPhone: selectedGym.phone || selectedGym.owner.phone,
      action: modalAction,
      endDate: targetEndDate,
      durationLabel,
      notes: adminNotes.trim() || undefined
    });

    setActionLoading(false);

    if (result.success) {
      showToast(
        modalAction === 'activate'
          ? 'Subscription activated & owner notified!'
          : modalAction === 'extend'
          ? 'Subscription extended & owner notified!'
          : modalAction === 'suspend'
          ? 'Gym access suspended.'
          : 'Subscription expired.'
      );

      if (result.whatsappResult) {
        setWhatsAppPrompt(result.whatsappResult);
      } else {
        setSelectedGym(null);
      }

      await loadStats();
      await loadGyms();
    } else {
      setActionError(result.error || 'Failed to update subscription');
    }
  };

  const handleSendNotification = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotifDeliveryError(null);

    if (!notifTitle.trim() || !notifMessage.trim()) {
      setNotifDeliveryError('Please fill in both title and message.');
      return;
    }

    if (notifTarget === 'single' && !notifGymId) {
      setNotifDeliveryError('Please select a target gym owner.');
      return;
    }

    setNotifSending(true);
    const res = await adminService.sendAdminNotification({
      target: notifTarget,
      gymId: notifTarget === 'single' ? notifGymId : undefined,
      title: notifTitle.trim(),
      message: notifMessage.trim(),
      type: notifType
    });
    setNotifSending(false);

    if (res.success && res.count > 0) {
      const sentTitle = notifTitle.trim();
      setLastDeliveryReceipt({
        logId: res.logId,
        count: res.count,
        target: notifTarget,
        title: sentTitle,
        duplicate: res.duplicate,
        sentAt: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
      });
      showToast(`Confirmed delivery to ${res.count} gym owner(s)!`);
      setNotifTitle('');
      setNotifMessage('');
      setNotifGymId('');
      void loadNotifHistory();
    } else {
      const errMsg = res.error || 'Failed to confirm notification delivery in Supabase.';
      setNotifDeliveryError(errMsg);
      showToast(errMsg, 'error');
    }
  };

  const handleSaveEdit = async () => {
    if (!editingNotif) return;
    if (!editTitle.trim() || !editMessage.trim()) {
      showToast('Title and message cannot be empty.', 'error');
      return;
    }
    setEditSaving(true);
    try {
      const ok = await adminService.updateBroadcastLog(editingNotif.id, editTitle, editMessage);
      if (ok) {
        showToast('Notification updated successfully.');
        setEditingNotif(null);
        void loadNotifHistory();
      } else {
        showToast('Failed to update notification.', 'error');
      }
    } catch (err: any) {
      showToast(getUserFriendlyErrorMessage(err, 'Failed to update notification.'), 'error');
    } finally {
      setEditSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingNotifId) return;
    setDeleteDeleting(true);
    try {
      const ok = await adminService.deleteBroadcastLog(deletingNotifId);
      if (ok) {
        showToast('Notification removed from sent history.');
        setDeleteConfirmOpen(false);
        setDeletingNotifId(null);
        void loadNotifHistory();
      } else {
        showToast('Failed to delete notification.', 'error');
      }
    } catch (err: any) {
      showToast(getUserFriendlyErrorMessage(err, 'Failed to delete notification.'), 'error');
    } finally {
      setDeleteDeleting(false);
    }
  };

  const getStatusBadge = (status: GymStaxSubscriptionStatus) => {
    switch (status) {
      case 'active':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            <CheckCircle2 className="w-3 h-3" /> Active
          </span>
        );
      case 'trial':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-500/10 text-blue-400 border border-blue-500/20">
            <Clock className="w-3 h-3" /> Free Trial
          </span>
        );
      case 'expired':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-500/10 text-rose-400 border border-rose-500/20">
            <XCircle className="w-3 h-3" /> Expired
          </span>
        );
      case 'suspended':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/20">
            <AlertTriangle className="w-3 h-3" /> Suspended
          </span>
        );
    }
  };

  void telemetryTick;
  const obsSnapshot = getObservabilitySnapshot();
  const cacheStats = tenantCache.getStats();

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-brand-500 selection:text-white pb-20">
      {toastMessage && (
        <div
          className={`fixed top-5 right-5 z-50 px-4 py-3 rounded-xl shadow-2xl border flex items-center gap-2.5 text-sm animate-in fade-in slide-in-from-top-2 ${
            toastMessage.tone === 'error'
              ? 'bg-rose-950/95 text-rose-100 border-rose-500/40'
              : 'bg-slate-800 text-white border-slate-700'
          }`}
        >
          {toastMessage.tone === 'error' ? (
            <AlertTriangle className="w-4 h-4 text-rose-400 flex-shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
          )}
          <span>{toastMessage.text}</span>
        </div>
      )}

      {/* Top Sticky SaaS Header */}
      <header className="sticky top-0 z-30 bg-slate-900/95 border-b border-slate-800/80 backdrop-blur px-4 sm:px-8 py-3.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src="/logo.png"
            alt="GymStax"
            width={36}
            height={36}
            className="w-9 h-9 rounded-xl object-cover shadow shrink-0"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-bold text-base text-white tracking-tight">GymStax</span>
              <span className="text-[11px] font-semibold bg-brand-500/20 text-brand-400 px-2 py-0.5 rounded border border-brand-500/30">
                Platform Console
              </span>
            </div>
            <p className="text-xs text-slate-400 truncate">
              Master SaaS Operations, Subscriptions &amp; Messaging
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setShowTelemetryDetails((s) => !s)}
            className="hidden md:inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 hover:border-slate-700 text-xs text-slate-300 transition cursor-pointer"
            title="Toggle platform health diagnostics"
          >
            <span
              className={`w-2 h-2 rounded-full ${
                systemHealth?.authHealthy ? 'bg-emerald-400' : 'bg-amber-400'
              }`}
            />
            <span>{systemHealth?.authHealthy ? 'System Healthy' : 'Checking'}</span>
            {systemHealth?.latencyMs !== null && systemHealth?.latencyMs !== undefined && (
              <span className="text-slate-500">{systemHealth.latencyMs}ms</span>
            )}
            {showTelemetryDetails ? (
              <ChevronUp className="w-3.5 h-3.5 text-slate-500" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              void loadStats();
              void loadGyms();
              void loadHealthStatus();
              if (activeTab === 'history') void loadNotifHistory();
              if (activeTab === 'audit') void loadAuditLogs();
              showToast('Platform data refreshed.');
            }}
            disabled={gymsLoading}
            className="p-2 text-slate-400 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-lg transition disabled:opacity-50 cursor-pointer"
            title="Refresh Platform Data"
            aria-label="Refresh Platform Data"
          >
            <RefreshCw className={`w-4 h-4 ${gymsLoading ? 'animate-spin text-brand-400' : ''}`} />
          </button>

          <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 bg-slate-800/80 rounded-lg border border-slate-700 text-xs">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span className="text-slate-300 font-medium">{adminUser?.owner_name || 'Admin'}</span>
          </div>

          <button
            type="button"
            onClick={adminLogout}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 hover:text-rose-300 rounded-lg text-xs font-semibold transition border border-rose-500/20 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Sign Out</span>
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-8 pt-6 space-y-6">
        {/* Optional Expandable Diagnostics Strip */}
        {showTelemetryDetails && (
          <section
            aria-label="System Health and Telemetry"
            className="bg-slate-900/90 border border-slate-800 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs animate-in fade-in duration-150"
          >
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="inline-flex items-center gap-1.5 font-semibold text-slate-200">
                <Activity className="w-3.5 h-3.5 text-brand-400" />
                <span>Diagnostics:</span>
              </span>
              {systemHealth && (
                <span className="text-slate-400">
                  Supabase Ping: <strong className="text-slate-200">{systemHealth.latencyMs !== null ? `${systemHealth.latencyMs}ms` : 'N/A'}</strong> · Circuit:{' '}
                  <strong className="text-slate-200">{systemHealth.circuitState}</strong>
                </span>
              )}
            </div>
            <div className="flex items-center gap-4 flex-wrap text-slate-400">
              <span>
                API p95: <strong className="text-slate-200">{obsSnapshot.api.p95LatencyMs ?? 0}ms</strong> ({obsSnapshot.api.totalRequests} req)
              </span>
              <span>
                Err Rate: <strong className="text-slate-200">{obsSnapshot.api.errorRate}%</strong>
              </span>
              <span>
                Cache Hit: <strong className="text-slate-200">{cacheStats.hitRate}%</strong> ({cacheStats.entries} keys)
              </span>
            </div>
          </section>
        )}

        {/* Overview KPIs & Status Filters */}
        <AdminStatsCards
          stats={stats}
          loading={statsLoading}
          activeStatusFilter={statusFilter}
          onSelectStatusFilter={(status) => {
            setStatusFilter(status);
            setGymPage(1);
            setActiveTab('gyms');
          }}
        />

        {/* Workspace Navigation Tabs */}
        <nav
          aria-label="Admin Workspace Sections"
          className="flex items-center gap-2 border-b border-slate-800 pb-2.5 overflow-x-auto"
        >
          <button
            type="button"
            onClick={() => setActiveTab('gyms')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 shrink-0 cursor-pointer ${
              activeTab === 'gyms'
                ? 'bg-brand-500 text-white shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-slate-900'
            }`}
          >
            <Building2 className="w-4 h-4" />
            <span>Gym Directory</span>
            <span className="px-1.5 py-0.2 rounded-md bg-black/20 text-[10px]">
              {gymTotalRecords || stats.totalGyms}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('notifications')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 shrink-0 cursor-pointer ${
              activeTab === 'notifications'
                ? 'bg-brand-500 text-white shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-slate-900'
            }`}
          >
            <Send className="w-4 h-4" />
            <span>Send Notification</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 shrink-0 cursor-pointer ${
              activeTab === 'history'
                ? 'bg-brand-500 text-white shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-slate-900'
            }`}
          >
            <Bell className="w-4 h-4" />
            <span>Notification History</span>
            {notifTotalRecords > 0 && (
              <span className="px-1.5 py-0.2 rounded-md bg-black/20 text-[10px]">
                {notifTotalRecords}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('audit')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 shrink-0 cursor-pointer ${
              activeTab === 'audit'
                ? 'bg-brand-500 text-white shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-slate-900'
            }`}
          >
            <ShieldAlert className="w-4 h-4" />
            <span>Audit Logs</span>
          </button>
        </nav>

        {/* Active Tab Content */}
        <div key={activeTab} className="page-transition">
          {activeTab === 'gyms' && (
            <AdminGymsSection
              gyms={gyms}
              gymsLoading={gymsLoading}
              gymsError={gymsError}
              gymPage={gymPage}
              gymTotalPages={gymTotalPages}
              gymTotalRecords={gymTotalRecords}
              pageSize={pageSize}
              searchQuery={searchQuery}
              statusFilter={statusFilter}
              sortBy={sortBy}
              exportingCsv={exportingCsv}
              onSearchChange={(val) => {
                setSearchQuery(val);
                setGymPage(1);
              }}
              onStatusFilterChange={(status) => {
                setStatusFilter(status);
                setGymPage(1);
              }}
              onSortChange={(nextSort) => {
                setSortBy(nextSort);
                setGymPage(1);
              }}
              onPageChange={setGymPage}
              onRetry={() => void loadGyms()}
              onExportCSV={() => void handleExportCSV()}
              onManageGym={handleOpenGymManage}
              getStatusBadge={getStatusBadge}
            />
          )}

          {activeTab === 'notifications' && (
            <AdminNotificationComposer
              notifTarget={notifTarget}
              notifGymId={notifGymId}
              notifType={notifType}
              notifTitle={notifTitle}
              notifMessage={notifMessage}
              notifSending={notifSending}
              gymsList={
                allGymsList.length > 0
                  ? allGymsList
                  : gyms.map((g) => ({
                      id: g.id,
                      gym_name: g.gym_name,
                      owner_name: g.owner.owner_name,
                      phone: g.phone || g.owner.phone
                    }))
              }
              deliveryError={notifDeliveryError}
              lastReceipt={lastDeliveryReceipt}
              onChangeTarget={(t) => {
                setNotifTarget(t);
                setNotifDeliveryError(null);
              }}
              onChangeGymId={(id) => {
                setNotifGymId(id);
                setNotifDeliveryError(null);
              }}
              onChangeType={setNotifType}
              onChangeTitle={(t) => {
                setNotifTitle(t);
                setNotifDeliveryError(null);
              }}
              onChangeMessage={(m) => {
                setNotifMessage(m);
                setNotifDeliveryError(null);
              }}
              onSubmit={handleSendNotification}
              onGoToHistory={() => setActiveTab('history')}
            />
          )}

          {activeTab === 'history' && (
            <AdminNotificationHistory
              logs={notifHistory}
              loading={notifLoading}
              error={notifError}
              page={notifPage}
              totalPages={notifTotalPages}
              totalRecords={notifTotalRecords}
              pageSize={pageSize}
              targetFilter={historyTargetFilter}
              searchQuery={historySearch}
              onChangeTargetFilter={(f) => {
                setHistoryTargetFilter(f);
                setNotifPage(1);
              }}
              onChangeSearch={(q) => {
                setHistorySearch(q);
                setNotifPage(1);
              }}
              onPageChange={setNotifPage}
              onRefresh={() => void loadNotifHistory()}
              onEdit={(notif) => {
                setEditingNotif(notif);
                setEditTitle(notif.title);
                setEditMessage(notif.message);
              }}
              onRequestDelete={(id) => {
                setDeletingNotifId(id);
                setDeleteConfirmOpen(true);
              }}
              onGoToCompose={() => setActiveTab('notifications')}
            />
          )}

          {activeTab === 'audit' && (
            <AdminAuditLogsSection
              logs={auditLogs}
              loading={auditLoading}
              error={auditError}
              page={auditPage}
              totalPages={auditTotalPages}
              totalRecords={auditTotalRecords}
              onPageChange={setAuditPage}
              onRefresh={() => void loadAuditLogs()}
            />
          )}
        </div>
      </main>

      <AdminGymManageModal
        selectedGym={selectedGym}
        modalAction={modalAction}
        actionDurationDays={actionDurationDays}
        customEndDate={customEndDate}
        adminNotes={adminNotes}
        actionLoading={actionLoading}
        actionError={actionError}
        whatsAppPrompt={whatsAppPrompt}
        onClose={() => setSelectedGym(null)}
        onChangeAction={setModalAction}
        onChangeDurationDays={setActionDurationDays}
        onChangeCustomEndDate={setCustomEndDate}
        onChangeNotes={setAdminNotes}
        onExecute={handleExecuteAction}
        getStatusBadge={getStatusBadge}
      />

      {inactivityWarning && (
        <div className="fixed inset-0 z-[100] bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Security Auto-Logout Warning"
            className="bg-slate-900 border-2 border-amber-500/50 rounded-2xl p-6 max-w-md w-full shadow-2xl animate-in fade-in zoom-in-95 space-y-4"
          >
            <div className="flex items-center gap-3 text-amber-400">
              <div className="p-2.5 bg-amber-500/10 rounded-xl border border-amber-500/20">
                <AlertTriangle className="w-6 h-6 animate-pulse" />
              </div>
              <div>
                <h3 className="font-bold text-white text-base">Security Auto-Logout Warning</h3>
                <p className="text-xs text-amber-300/80">Inactivity detected on platform admin session</p>
              </div>
            </div>

            <p className="text-sm text-slate-300 leading-relaxed">
              For platform security, your administrative session will automatically terminate in{' '}
              <span className="font-bold text-white font-mono text-base px-2 py-0.5 rounded bg-slate-950 border border-slate-800">
                {inactivitySecondsLeft}s
              </span>
              . Click below to continue your current session.
            </p>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={adminLogout}
                className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-xl transition cursor-pointer"
              >
                Log Out Now
              </button>
              <button
                type="button"
                onClick={resetInactivityTimer}
                className="px-5 py-2.5 bg-brand-500 hover:bg-brand-600 text-white text-xs font-bold rounded-xl transition shadow-lg shadow-brand-500/25 flex items-center gap-1.5 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>Stay Logged In</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {editingNotif && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Edit Notification"
            className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-lg p-6 shadow-2xl animate-in fade-in zoom-in-95 space-y-4"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <h3 className="font-bold text-white text-base flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-brand-400" />
                <span>Edit Notification</span>
              </h3>
              <button
                type="button"
                onClick={() => setEditingNotif(null)}
                aria-label="Close modal"
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">
                  Title
                </label>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">
                  Message
                </label>
                <textarea
                  value={editMessage}
                  onChange={(e) => setEditMessage(e.target.value)}
                  rows={4}
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setEditingNotif(null)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-xl transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveEdit}
                disabled={editSaving}
                className="px-5 py-2 bg-brand-500 hover:bg-brand-600 text-white text-xs font-bold rounded-xl transition shadow-lg shadow-brand-500/25 flex items-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                {editSaving ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <span>Save Changes</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteConfirmOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Delete Notification"
            className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md p-6 shadow-2xl animate-in fade-in zoom-in-95 space-y-4"
          >
            <div className="flex items-center gap-3 text-rose-400">
              <div className="p-2.5 bg-rose-500/10 rounded-xl border border-rose-500/20">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-white text-base">Delete Notification</h3>
                <p className="text-xs text-slate-400">Remove from sent notification log</p>
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              Are you sure you want to remove this broadcast record from the sent notification log? Audit history entries remain in security audit logs.
            </p>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setDeleteConfirmOpen(false);
                  setDeletingNotifId(null);
                }}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-xl transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deleteDeleting}
                className="px-5 py-2 bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold rounded-xl transition shadow-lg shadow-rose-900/30 flex items-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                {deleteDeleting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Deleting...</span>
                  </>
                ) : (
                  <span>Yes, Delete</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
