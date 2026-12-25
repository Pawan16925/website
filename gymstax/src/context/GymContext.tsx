import React, { createContext, useContext, useState, useEffect, useMemo, useCallback, useRef, ReactNode } from 'react';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import { supabase, isSupabaseConfigured, getSupabaseConfigIssue } from '../lib/supabase';
import {
  Member,
  MembershipPlan,
  Payment,
  WhatsAppTemplate,
  AppNotification,
  AttendanceRecord,
  Expense,
  MemberStatus,
  PaymentMode,
  Gender,
  Batch
} from '../types';
import { DEFAULT_WHATSAPP_TEMPLATES } from '../data/initialData';
import { getDaysRemaining, TODAY_ISO, calculateExpiryDate, getTodayDateString, formatDisplayDate } from '../utils/dateUtils';
import { triggerSoftHaptic } from '../utils/haptics';
import { generateUUID } from '../utils/uuid';
import { getUserFriendlyErrorMessage, isAuthOrSecurityError } from '../utils/errorHandler';
import { setGymCache, invalidateGymCache } from '../utils/cacheManager';
import { InFlightDeduplicator, runWithConcurrency } from '../utils/resilience';
import { sanitizeText } from '../utils/validation';
import { getConnectivityStatus } from '../utils/networkMonitor';
import {
  acknowledgeAndDeleteNotification,
  addPendingAckId,
  fetchGymInboxNotifications,
  flushPendingNotificationAcks,
  loadPendingAckIds,
  mapDbNotificationRow,
  mergeDbNotifications
} from '../services/notificationService';

const gymFetchDeduplicator = new InFlightDeduplicator();
const notificationSyncDeduplicator = new InFlightDeduplicator();

interface GymContextType {
  members: Member[];
  plans: MembershipPlan[];
  payments: Payment[];
  templates: WhatsAppTemplate[];
  notifications: AppNotification[];
  incomingNotifications: AppNotification[];
  notificationSyncMode: 'realtime' | 'polling' | 'offline';
  attendance: AttendanceRecord[];
  expenses: Expense[];
  isDataLoading: boolean;
  dataError: string | null;
  refreshData: () => Promise<void>;

  // Navigation
  activeTab: 'home' | 'members' | 'plans' | 'payments' | 'more';
  setActiveTab: (tab: 'home' | 'members' | 'plans' | 'payments' | 'more') => void;

  // Real Database Actions
  addMember: (data: {
    name: string;
    phone: string;
    gender: Gender;
    batch: Batch;
    email?: string;
    height?: number;
    weight?: number;
    address?: string;
    planId: string;
    startDate: string;
    expiryDate: string;
    admissionFee: number;
    membershipFee: number;
    discount: number;
    amountPaid: number;
    paymentMode: PaymentMode;
    notes?: string;
  }) => Promise<{ member: Member; payment: Payment }>;

  updateMember: (memberId: string, updates: Partial<Member>) => Promise<void>;
  deleteMember: (memberId: string) => Promise<void>;

  renewMember: (data: {
    memberId: string;
    planId: string;
    planName: string;
    startDate: string;
    expiryDate: string;
    membershipFee: number;
    discount: number;
    amountPaid: number;
    dueAmount: number;
    paymentMode: PaymentMode;
    notes?: string;
  }) => Promise<{ member: Member; payment: Payment }>;

  collectDuePayment: (data: {
    memberId: string;
    amount: number;
    paymentMode: PaymentMode;
    notes?: string;
  }) => Promise<Payment>;

  // Attendance Actions
  checkInMember: (memberId: string, batch?: Batch, notes?: string) => Promise<AttendanceRecord>;
  checkOutMember: (attendanceId: string) => Promise<void>;
  deleteAttendance: (attendanceId: string) => Promise<void>;
  isMemberCheckedInToday: (memberId: string) => boolean;
  todayAttendanceList: AttendanceRecord[];
  todayAttendanceCount: number;

  // Expense Tracking Actions
  addExpense: (expense: Omit<Expense, 'id' | 'gym_id' | 'created_at'>) => Promise<Expense>;
  deleteExpense: (expenseId: string) => Promise<void>;

  // Bulk Import
  bulkImportMembers: (membersList: Array<{
    name: string;
    phone: string;
    gender?: Gender;
    batch?: Batch;
    planName?: string;
    joiningDate?: string;
  }>) => Promise<{ imported: number; errors: string[] }>;

  saveTemplate: (templateId: string, newContent: string) => Promise<void>;
  addMembershipPlan: (plan: Omit<MembershipPlan, 'id' | 'gym_id'>) => Promise<void>;
  updateMembershipPlan: (id: string, updates: Partial<MembershipPlan>) => Promise<void>;
  deleteMembershipPlan: (id: string) => Promise<void>;

  markNotificationRead: (id: string) => void;
  acknowledgeNotification: (id: string) => Promise<void>;
  clearAllNotifications: () => void;
  syncNotifications: () => Promise<void>;

  // Computed Real-Time Metrics
  metrics: {
    totalMembers: number;
    activeMembers: number;
    expiringSoonMembers: number;
    expiredMembers: number;
    paymentDueMembers: number;
    todayCollectionTotal: number;
    todayPaymentsCount: number;
    todayCash: number;
    todayOnline: number;
    totalPendingFees: number;
    monthCollectionTotal: number;
    todayAttendanceCount: number;
    inactiveMembersCount: number;
    todayExpenseTotal: number;
    monthExpenseTotal: number;
    netMonthProfit: number;
  };
}

const GymContext = createContext<GymContextType | undefined>(undefined);

export const GymProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { currentGym } = useAuth();
  const { showToast } = useToast();
  const gymId = currentGym?.id || '';

  const [members, setMembers] = useState<Member[]>([]);
  const [plans, setPlans] = useState<MembershipPlan[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [templates, setTemplates] = useState<WhatsAppTemplate[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [dbNotifications, setDbNotifications] = useState<AppNotification[]>([]);
  const [notificationSyncMode, setNotificationSyncMode] = useState<'realtime' | 'polling' | 'offline'>('polling');

  const knownDbNotifIdsRef = useRef<Set<string>>(new Set());
  const hasInitializedNotifsRef = useRef<boolean>(false);

  const [isDataLoading, setIsDataLoading] = useState<boolean>(true);
  const [dataError, setDataError] = useState<string | null>(null);

  const getInitialTabFromUrl = (): 'home' | 'members' | 'plans' | 'payments' | 'more' => {
    if (typeof window === 'undefined' || !window.location) return 'home';
    const path = window.location.pathname.toLowerCase().replace(/^\/+|\/+$/g, '');
    if (path === 'members') return 'members';
    if (path === 'plans') return 'plans';
    if (path === 'payments') return 'payments';
    if (path === 'more' || path === 'settings') return 'more';
    return 'home';
  };

  const [activeTab, setActiveTabState] = useState<'home' | 'members' | 'plans' | 'payments' | 'more'>(() => getInitialTabFromUrl());

  const setActiveTab = (tab: 'home' | 'members' | 'plans' | 'payments' | 'more') => {
    setActiveTabState(tab);
    if (typeof window !== 'undefined' && window.location) {
      if (!window.location.pathname.startsWith('/member') && !window.location.pathname.startsWith('/portal')) {
        const targetPath = tab === 'home' ? '/dashboard' : `/${tab}`;
        if (window.location.pathname !== targetPath) {
          window.history.pushState(null, '', targetPath);
        }
      }
    }
  };

  useEffect(() => {
    const handlePopState = () => {
      if (!window.location.pathname.startsWith('/member') && !window.location.pathname.startsWith('/portal')) {
        setActiveTabState(getInitialTabFromUrl());
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const isCloud = isSupabaseConfigured();

  const isMissingTableError = (err: any): boolean => {
    const code = String(err?.code || '').toUpperCase();
    const msg = String(err?.message || '').toLowerCase();
    return code === '42P01' || code === 'PGRST205' || msg.includes('does not exist') || msg.includes('could not find the table');
  };

  // Resilient cache helpers (used strictly for post-fetch sync, never to bypass network/security errors)
  const saveLocalTable = (table: string, data: any) => {
    if (gymId) {
      setGymCache(gymId, table, data);
    }
  };

  // Fetch all real database records for this gym in parallel with explicit column projections and O(N) Map joins
  const fetchData = useCallback(async () => {
    if (!gymId) {
      setMembers([]);
      setPlans([]);
      setPayments([]);
      setTemplates([]);
      setAttendance([]);
      setExpenses([]);
      setDbNotifications([]);
      setDataError(null);
      setIsDataLoading(false);
      return;
    }

    if (!isCloud) {
      setMembers([]);
      setPlans([]);
      setPayments([]);
      setTemplates([]);
      setAttendance([]);
      setExpenses([]);
      setDbNotifications([]);
      setDataError(getSupabaseConfigIssue() || 'Supabase is not configured. Please check your .env settings.');
      setIsDataLoading(false);
      return;
    }

    return gymFetchDeduplicator.run(`gym:fetch:${gymId}`, async () => {
      setIsDataLoading(true);
      setDataError(null);

      try {
        const [
          plansRes,
          membersRes,
          membershipsRes,
          paymentsRes,
          templatesRes,
          notifsRes,
          attendanceRes,
          expensesRes
        ] = await Promise.all([
          supabase
            .from('membership_plans')
            .select('id, gym_id, name, duration_days, duration_months, price, admission_fee, description, status, created_at, updated_at')
            .eq('gym_id', gymId)
            .order('created_at', { ascending: false }),
          supabase
            .from('members')
            .select('id, gym_id, member_name, member_id, phone, email, gender, batch, height, weight, address, portal_token, joining_date, status, notes, created_at, updated_at')
            .eq('gym_id', gymId)
            .order('created_at', { ascending: false }),
          supabase
            .from('memberships')
            .select('id, gym_id, member_id, plan_id, plan_name, start_date, expiry_date, status, created_at, updated_at')
            .eq('gym_id', gymId),
          supabase
            .from('payments')
            .select('id, gym_id, member_id, membership_id, receipt_number, admission_amount, membership_fee, amount_payable, discount, amount_paid, due_amount, payment_mode, payment_date, type, notes, member_name, member_phone, batch, plan_name, membership_start_date, membership_expiry_date, created_at')
            .eq('gym_id', gymId)
            .order('payment_date', { ascending: false }),
          supabase
            .from('whatsapp_templates')
            .select('id, gym_id, template_key, template_name, template_content, created_at, updated_at')
            .eq('gym_id', gymId),
          supabase
            .from('gymstax_notifications')
            .select('id, gym_id, title, message, type, read, metadata, created_at')
            .eq('gym_id', gymId)
            .order('created_at', { ascending: false })
            .limit(100),
          supabase
            .from('gym_attendance')
            .select('id, gym_id, member_id, attendance_date, check_in_time, check_out_time, batch, notes, created_at')
            .eq('gym_id', gymId)
            .order('check_in_time', { ascending: false })
            .limit(1000),
          supabase
            .from('gym_expenses')
            .select('id, gym_id, title, category, amount, payment_mode, expense_date, notes, created_at')
            .eq('gym_id', gymId)
            .order('expense_date', { ascending: false })
            .limit(1000)
        ]);

        if (plansRes.error) throw plansRes.error;
        if (membersRes.error) throw membersRes.error;
        if (membershipsRes.error) throw membershipsRes.error;
        if (paymentsRes.error) throw paymentsRes.error;
        if (templatesRes.error) throw templatesRes.error;

        // Never seed default or demo membership plans automatically; owners configure their own plans.
        const resolvedPlans = (plansRes.data as MembershipPlan[]) || [];

        let resolvedTemplates = (templatesRes.data as WhatsAppTemplate[]) || [];
        if (resolvedTemplates.length === 0) {
          const newTemplates = DEFAULT_WHATSAPP_TEMPLATES.map((t) => ({
            gym_id: gymId,
            template_key: t.template_key,
            template_name: t.template_name,
            template_content: t.template_content
          }));
          const { data: insertedTpls, error: insTplErr } = await supabase
            .from('whatsapp_templates')
            .insert(newTemplates)
            .select();
          if (insTplErr) throw insTplErr;
          if (insertedTpls) {
            resolvedTemplates = insertedTpls as WhatsAppTemplate[];
          }
        }

        const membersData = (membersRes.data as any[]) || [];
        const membershipsData = (membershipsRes.data as any[]) || [];
        const paymentsData = (paymentsRes.data as any[]) || [];

        // O(N) lookup maps to eliminate N^2 scans
        const memberById = new Map<string, any>();
        membersData.forEach((m) => memberById.set(m.id, m));

        const membershipById = new Map<string, any>();
        const latestMembershipByMemberId = new Map<string, any>();
        const activeMembershipByMemberId = new Map<string, any>();
        membershipsData.forEach((ms) => {
          membershipById.set(ms.id, ms);
          if (!latestMembershipByMemberId.has(ms.member_id)) {
            latestMembershipByMemberId.set(ms.member_id, ms);
          }
          if (ms.status === 'active' && !activeMembershipByMemberId.has(ms.member_id)) {
            activeMembershipByMemberId.set(ms.member_id, ms);
          }
        });

        const enrichedPayments: Payment[] = paymentsData.map((p: any) => {
          const member = p.member_id ? memberById.get(p.member_id) : undefined;
          const membership =
            (p.membership_id ? membershipById.get(p.membership_id) : undefined) ||
            (p.member_id ? latestMembershipByMemberId.get(p.member_id) : undefined);

          return {
            ...p,
            member_name: p.member_name || member?.member_name || 'Member',
            member_phone: p.member_phone || member?.phone || '',
            batch: p.batch || member?.batch || 'morning',
            plan_name: p.plan_name || membership?.plan_name || 'Standard Pass',
            membership_start_date: p.membership_start_date || membership?.start_date || member?.joining_date || p.payment_date,
            membership_expiry_date: p.membership_expiry_date || membership?.expiry_date || member?.joining_date || p.payment_date
          };
        });

        const paymentsByMemberId = new Map<string, Payment[]>();
        enrichedPayments.forEach((p) => {
          if (!p.member_id) return;
          const arr = paymentsByMemberId.get(p.member_id);
          if (arr) arr.push(p);
          else paymentsByMemberId.set(p.member_id, [p]);
        });

        const enrichedMembers: Member[] = membersData.map((m: any) => {
          const activeMembership = activeMembershipByMemberId.get(m.id);
          const memberPayments = paymentsByMemberId.get(m.id) || [];

          const totalPaid = memberPayments.reduce((sum, p) => sum + (Number(p.amount_paid) || 0), 0);
          const latestPayment = memberPayments[0];
          const totalPayable = memberPayments.reduce((sum, p) => sum + (Number(p.amount_payable) || 0), 0);
          const totalDue = latestPayment ? Number(latestPayment.due_amount || 0) : 0;

          let computedStatus: MemberStatus = m.status;
          if (activeMembership?.expiry_date) {
            const daysRemaining = getDaysRemaining(activeMembership.expiry_date, TODAY_ISO);
            if (daysRemaining < 0) {
              computedStatus = 'expired';
            } else if (daysRemaining <= (currentGym?.expiry_alert_days || 7)) {
              computedStatus = 'expiring_soon';
            } else if (totalDue > 0) {
              computedStatus = 'payment_due';
            } else {
              computedStatus = 'active';
            }
          }

          let token = m.portal_token;
          if (!token) {
            token = generateUUID();
            void supabase
              .from('members')
              .update({ portal_token: token })
              .eq('id', m.id)
              .then(({ error }) => {
                if (error) console.warn('portal_token backfill notice:', error.message);
              });
          }

          return {
            ...m,
            portal_token: token,
            membership_id: activeMembership?.id,
            plan_id: activeMembership?.plan_id,
            plan_name: activeMembership?.plan_name || 'Standard Pass',
            membership_start_date: activeMembership?.start_date || m.joining_date,
            membership_expiry_date: activeMembership?.expiry_date || m.joining_date,
            total_amount_payable: totalPayable,
            total_amount_paid: totalPaid,
            total_due_amount: totalDue,
            status: computedStatus
          };
        });

        // Automated Subscription Expiry Reminders (non-fatal background RPC)
        void supabase.rpc('generate_subscription_expiry_reminders').then(({ error: rpcErr }) => {
          if (rpcErr && !isMissingTableError(rpcErr) && !String(rpcErr.message || '').includes('function')) {
            console.warn('generate_subscription_expiry_reminders notice:', rpcErr.message);
          }
        });

        if (notifsRes.error) {
          if (!isMissingTableError(notifsRes.error)) throw notifsRes.error;
        } else if (notifsRes.data) {
          const pendingAckSet = new Set(loadPendingAckIds(gymId));
          const merged = mergeDbNotifications(notifsRes.data, gymId, pendingAckSet);
          merged.forEach((n) => knownDbNotifIdsRef.current.add(n.id));
          hasInitializedNotifsRef.current = true;
          setDbNotifications(merged);
        }

        let resolvedAttendance: AttendanceRecord[] = [];
        if (attendanceRes.error) {
          if (!isMissingTableError(attendanceRes.error)) throw attendanceRes.error;
        } else if (attendanceRes.data) {
          resolvedAttendance = attendanceRes.data.map((a: any) => {
            const mem = memberById.get(a.member_id);
            return {
              ...a,
              member_name: mem?.member_name || 'Member',
              member_phone: mem?.phone || '',
              member_batch: mem?.batch || a.batch || 'morning'
            };
          });
        }

        let resolvedExpenses: Expense[] = [];
        if (expensesRes.error) {
          if (!isMissingTableError(expensesRes.error)) throw expensesRes.error;
        } else if (expensesRes.data) {
          resolvedExpenses = expensesRes.data as Expense[];
        }

        saveLocalTable('members', enrichedMembers);
        saveLocalTable('plans', resolvedPlans);
        saveLocalTable('payments', enrichedPayments);
        saveLocalTable('templates', resolvedTemplates);
        saveLocalTable('attendance', resolvedAttendance);
        saveLocalTable('expenses', resolvedExpenses);

        setMembers(enrichedMembers);
        setPlans(resolvedPlans);
        setPayments(enrichedPayments);
        setTemplates(resolvedTemplates);
        setAttendance(resolvedAttendance);
        setExpenses(resolvedExpenses);
      } catch (err: any) {
        console.error('Fetch gym data error:', err);
        const friendly = getUserFriendlyErrorMessage(err, 'Unable to load gym data. Please try again.');
        setDataError(friendly);

        if (isAuthOrSecurityError(err)) {
          setMembers([]);
          setPlans([]);
          setPayments([]);
          setTemplates([]);
          setAttendance([]);
          setExpenses([]);
          setDbNotifications([]);
          if (gymId) invalidateGymCache(gymId);
        }
      } finally {
        setIsDataLoading(false);
      }
    });
  }, [gymId, isCloud, currentGym?.expiry_alert_days]);

  const applyIncomingDbNotifications = useCallback(
    (nextList: AppNotification[], announceNew: boolean) => {
      if (announceNew && hasInitializedNotifsRef.current) {
        for (const item of nextList) {
          if (!knownDbNotifIdsRef.current.has(item.id) && !item.read) {
            showToast({
              type: 'info',
              title: item.title,
              message: item.message,
              duration: 5500
            });
            break; // Show top newest alert cleanly without flooding toast stack
          }
        }
      }
      nextList.forEach((item) => knownDbNotifIdsRef.current.add(item.id));
      hasInitializedNotifsRef.current = true;
      setDbNotifications(nextList);
    },
    [showToast]
  );

  // Lightweight notification sync (used by Realtime fallback, polling, focus, & reconnect)
  const syncNotifications = useCallback(async () => {
    if (!gymId || !isCloud) return;
    if (!getConnectivityStatus().isOnline) {
      setNotificationSyncMode('offline');
      return;
    }

    return notificationSyncDeduplicator.run(`notif-sync:${gymId}`, async () => {
      try {
        await flushPendingNotificationAcks(gymId);
        const { notifications: latest, missingTable } = await fetchGymInboxNotifications(gymId);
        if (!missingTable) {
          applyIncomingDbNotifications(latest, true);
        }
      } catch (err) {
        console.warn('Background notification sync notice:', err);
      }
    });
  }, [gymId, isCloud, applyIncomingDbNotifications]);

  // Reset notification tracking cleanly on gym switch / logout
  useEffect(() => {
    knownDbNotifIdsRef.current.clear();
    hasInitializedNotifsRef.current = false;
  }, [gymId]);

  useEffect(() => {
    void fetchData();

    // Automatically re-fetch fresh data from Supabase when connection is restored
    const handleReconnected = () => {
      void fetchData();
      void syncNotifications();
    };
    window.addEventListener('gymstax:online', handleReconnected);
    return () => {
      window.removeEventListener('gymstax:online', handleReconnected);
    };
  }, [fetchData, syncNotifications]);

  // Real-Time Delivery + 20s Polling Fallback for gymstax_notifications
  useEffect(() => {
    if (!gymId || !isCloud) {
      setNotificationSyncMode('offline');
      return;
    }

    let isMounted = true;
    void syncNotifications();

    const channel = supabase
      .channel(`gymstax-notifications-${gymId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'gymstax_notifications',
          filter: `gym_id=eq.${gymId}`
        },
        (payload: any) => {
          if (!isMounted) return;

          if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
            const row = payload.new;
            if (!row?.id || (row.gym_id && row.gym_id !== gymId)) return;
            const pendingAck = new Set(loadPendingAckIds(gymId));
            if (pendingAck.has(String(row.id))) return;

            const mapped = mapDbNotificationRow(row);
            setDbNotifications((prev) => {
              const filtered = prev.filter((item) => item.id !== mapped.id);
              const next = [mapped, ...filtered].sort(
                (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
              );
              return next;
            });

            if (payload.eventType === 'INSERT' && !knownDbNotifIdsRef.current.has(mapped.id)) {
              knownDbNotifIdsRef.current.add(mapped.id);
              showToast({
                type: 'info',
                title: mapped.title,
                message: mapped.message,
                duration: 5500
              });
            }
          } else if (payload.eventType === 'DELETE') {
            const oldId = payload.old?.id ? String(payload.old.id) : '';
            if (!oldId) return;
            setDbNotifications((prev) => prev.filter((item) => item.id !== oldId));
          }
        }
      )
      .subscribe((status) => {
        if (!isMounted) return;
        if (status === 'SUBSCRIBED') {
          setNotificationSyncMode('realtime');
          void syncNotifications();
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          setNotificationSyncMode('polling');
        }
      });

    // Polling fallback (20s while tab visible & online) + focus/visibility instant sync
    const pollTimer = window.setInterval(() => {
      if (
        typeof document !== 'undefined' &&
        document.visibilityState === 'visible' &&
        getConnectivityStatus().isOnline
      ) {
        void syncNotifications();
      }
    }, 20000);

    const handleVisibilityOrFocus = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      if (getConnectivityStatus().isOnline) {
        void syncNotifications();
      }
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      isMounted = false;
      window.clearInterval(pollTimer);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      void supabase.removeChannel(channel);
    };
  }, [gymId, isCloud, syncNotifications, showToast]);

  // Compute Notifications dynamically
  useEffect(() => {
    // Start with persistent database notifications (broadcasts, subscription renewal, expiry warnings)
    const list: AppNotification[] = [...dbNotifications];
    const threshold = currentGym?.expiry_alert_days || 7;

    // Read set of previously cleared dynamic member notification IDs
    let clearedIds = new Set<string>();
    if (gymId) {
      try {
        const stored = localStorage.getItem(`gymstax_${gymId}_cleared_member_notifs`);
        if (stored) clearedIds = new Set(JSON.parse(stored));
      } catch (e) {
        // ignore
      }
    }

    members.forEach((m) => {
      if (m.membership_expiry_date) {
        const days = getDaysRemaining(m.membership_expiry_date, TODAY_ISO);
        const expId = `notif_exp_${m.id}`;
        const expiredId = `notif_expired_${m.id}`;

        if (days >= 0 && days <= threshold && !clearedIds.has(expId)) {
          list.push({
            id: expId,
            title: days === 0 ? 'Membership Expires Today' : `Expiring in ${days} days`,
            message: `${m.member_name}'s (${m.batch.toUpperCase()}) plan ends on ${formatDisplayDate(m.membership_expiry_date)}`,
            type: 'expiry',
            member_id: m.id,
            created_at: new Date().toISOString(),
            read: false
          });
        } else if (days < 0 && !clearedIds.has(expiredId)) {
          list.push({
            id: expiredId,
            title: 'Membership Expired',
            message: `${m.member_name}'s pass has expired`,
            type: 'expiry',
            member_id: m.id,
            created_at: new Date().toISOString(),
            read: false
          });
        }
      }

      const dueId = `notif_due_${m.id}`;
      if ((m.total_due_amount || 0) > 0 && !clearedIds.has(dueId)) {
        list.push({
          id: dueId,
          title: 'Pending Fee Due',
          message: `${m.member_name} has outstanding due of ₹${m.total_due_amount?.toLocaleString('en-IN')}`,
          type: 'payment',
          member_id: m.id,
          created_at: new Date().toISOString(),
          read: false
        });
      }
    });

    setNotifications(list);
  }, [members, currentGym, dbNotifications, gymId]);

  // Collision-safe Receipt Number (sequence hint + short random entropy)
  const generateReceiptNumber = (): string => {
    const prefix = currentGym?.invoice_prefix || 'GYM';
    const year = new Date().getFullYear();
    const count = payments.length + 1;
    const entropy = generateUUID().slice(0, 4).toUpperCase();
    return `${prefix}-${year}-${String(count).padStart(6, '0')}-${entropy}`;
  };

  // Collision-safe Member ID
  const generateMemberId = (): string => {
    const prefix = currentGym?.invoice_prefix || 'GYM';
    const count = members.length + 101;
    const entropy = generateUUID().slice(0, 3).toUpperCase();
    return `${prefix}-${count}-${entropy}`;
  };

  // Helper to safely persist payments with denormalized snapshot data & unique receipt retry
  const insertPaymentRecord = async (newPayment: Payment) => {
    const buildPayload = (receiptNumber: string, includeSnapshots: boolean): Record<string, any> => {
      const base: Record<string, any> = {
        id: newPayment.id,
        gym_id: newPayment.gym_id,
        member_id: newPayment.member_id,
        membership_id: newPayment.membership_id,
        receipt_number: receiptNumber,
        admission_amount: newPayment.admission_amount,
        membership_fee: newPayment.membership_fee,
        amount_payable: newPayment.amount_payable,
        discount: newPayment.discount,
        amount_paid: newPayment.amount_paid,
        due_amount: newPayment.due_amount,
        payment_mode: newPayment.payment_mode,
        payment_date: newPayment.payment_date,
        type: newPayment.type,
        notes: newPayment.notes || null
      };
      if (includeSnapshots) {
        base.member_name = newPayment.member_name || null;
        base.member_phone = newPayment.member_phone || null;
        base.batch = newPayment.batch || null;
        base.plan_name = newPayment.plan_name || null;
        base.membership_start_date = newPayment.membership_start_date || null;
        base.membership_expiry_date = newPayment.membership_expiry_date || null;
      }
      return base;
    };

    let res = await supabase.from('payments').insert(buildPayload(newPayment.receipt_number, true));
    if (res.error && res.error.code === '23505') {
      const fallbackReceipt = `${newPayment.receipt_number}-${generateUUID().slice(0, 4).toUpperCase()}`;
      newPayment.receipt_number = fallbackReceipt;
      res = await supabase.from('payments').insert(buildPayload(fallbackReceipt, true));
    }
    if (res.error && res.error.message && (res.error.message.includes('column') || res.error.message.includes('does not exist'))) {
      return await supabase.from('payments').insert(buildPayload(newPayment.receipt_number, false));
    }
    return res;
  };

  // ==========================================================================
  // ACTION: ADD MEMBER (3-Step Enrollment)
  // ==========================================================================
  const addMember = async (data: {
    name: string;
    phone: string;
    gender: Gender;
    batch: Batch;
    email?: string;
    height?: number;
    weight?: number;
    address?: string;
    planId: string;
    startDate: string;
    expiryDate: string;
    admissionFee: number;
    membershipFee: number;
    discount: number;
    amountPaid: number;
    paymentMode: PaymentMode;
    notes?: string;
  }): Promise<{ member: Member; payment: Payment }> => {
    const memberId = generateUUID();
    const membershipId = generateUUID();
    const paymentId = generateUUID();

    const plan = plans.find((p) => p.id === data.planId);
    const planName = plan ? plan.name : 'Standard Pass';

    const netPayable = Math.max(0, data.admissionFee + data.membershipFee - data.discount);
    const dueAmount = Math.max(0, netPayable - data.amountPaid);
    const receiptNumber = generateReceiptNumber();
    const formattedMemberId = generateMemberId();

    const daysRemaining = getDaysRemaining(data.expiryDate, TODAY_ISO);
    let initialStatus: MemberStatus = 'active';
    if (daysRemaining < 0) initialStatus = 'expired';
    else if (daysRemaining <= (currentGym?.expiry_alert_days || 7)) initialStatus = 'expiring_soon';
    else if (dueAmount > 0) initialStatus = 'payment_due';

    const portalToken = generateUUID();

    const newMember: Member = {
      id: memberId,
      gym_id: gymId,
      member_name: data.name.trim(),
      member_id: formattedMemberId,
      phone: data.phone.trim(),
      email: data.email?.trim() ? data.email.trim().toLowerCase() : undefined,
      gender: data.gender,
      batch: data.batch,
      height: data.height,
      weight: data.weight,
      address: data.address?.trim() || '',
      portal_token: portalToken,
      joining_date: data.startDate,
      status: initialStatus,
      notes: data.notes?.trim() || '',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      membership_id: membershipId,
      plan_id: data.planId,
      plan_name: planName,
      membership_start_date: data.startDate,
      membership_expiry_date: data.expiryDate,
      total_amount_payable: netPayable,
      total_amount_paid: data.amountPaid,
      total_due_amount: dueAmount
    };

    const newPayment: Payment = {
      id: paymentId,
      gym_id: gymId,
      member_id: memberId,
      member_name: data.name.trim(),
      member_phone: data.phone.trim(),
      batch: data.batch,
      plan_name: planName,
      membership_id: membershipId,
      receipt_number: receiptNumber,
      admission_amount: data.admissionFee,
      membership_fee: data.membershipFee,
      amount_payable: netPayable,
      discount: data.discount,
      amount_paid: data.amountPaid,
      due_amount: dueAmount,
      payment_mode: data.paymentMode,
      payment_date: new Date().toISOString(),
      type: 'admission',
      notes: data.notes || '',
      created_at: new Date().toISOString(),
      membership_start_date: data.startDate,
      membership_expiry_date: data.expiryDate
    };

    if (!isCloud) {
      throw new Error(getSupabaseConfigIssue() || 'Supabase is not configured.');
    }
    if (!gymId) {
      throw new Error('Gym ID is not available. Please wait for your gym details to load or refresh the page.');
    }

    // 1. Insert Member into database
    const memberInsertPayload = {
        id: memberId,
        gym_id: gymId,
        member_name: newMember.member_name,
        member_id: newMember.member_id,
        phone: newMember.phone,
        email: newMember.email || null,
        gender: newMember.gender,
        batch: newMember.batch,
        height: newMember.height,
        weight: newMember.weight,
        address: newMember.address,
        portal_token: portalToken,
        joining_date: newMember.joining_date,
        status: newMember.status,
        notes: newMember.notes
      };

      let { error: memErr } = await supabase.from('members').insert(memberInsertPayload);

      // Resilient fallback: If remote database has a legacy unique constraint on members.email,
      // preserve email in notes and retry with email: null so enrollment NEVER fails!
      if (memErr && (memErr.message?.includes('members_email') || (memErr.message?.includes('email') && memErr.code === '23505'))) {
        console.warn('Legacy unique constraint on members.email detected in Supabase. Inserting with email fallback in notes.');
        const noteWithEmail = newMember.email ? `Email: ${newMember.email}. ${newMember.notes || ''}`.trim() : newMember.notes;
        const retry = await supabase.from('members').insert({
          ...memberInsertPayload,
          email: null,
          notes: noteWithEmail
        });
        memErr = retry.error;
      }

      if (memErr) {
        console.error('Failed to insert member into Supabase:', memErr);
        throw new Error(getUserFriendlyErrorMessage(memErr, 'Unable to save member. Please try again.'));
      }

      // 2. Insert Membership into database
      const { error: memshipErr } = await supabase.from('memberships').insert({
        id: membershipId,
        gym_id: gymId,
        member_id: memberId,
        plan_id: data.planId,
        plan_name: planName,
        start_date: data.startDate,
        expiry_date: data.expiryDate,
        status: 'active'
      });

      if (memshipErr) {
        console.error('Failed to insert membership into Supabase:', memshipErr);
        await supabase.from('members').delete().eq('id', memberId);
        throw new Error(getUserFriendlyErrorMessage(memshipErr, 'Unable to activate membership. Please try again.'));
      }

      // 3. Insert Payment into database (with snapshot data for permanent financial history)
      const { error: payErr } = await insertPaymentRecord(newPayment);

      if (payErr) {
        console.error('Failed to insert payment into Supabase:', payErr);
        await supabase.from('memberships').delete().eq('id', membershipId);
        await supabase.from('members').delete().eq('id', memberId);
        throw new Error(getUserFriendlyErrorMessage(payErr, 'Unable to record payment. Please try again.'));
      }

    setMembers((prev) => {
      const updated = [newMember, ...prev];
      saveLocalTable('members', updated);
      return updated;
    });
    setPayments((prev) => {
      const updated = [newPayment, ...prev];
      saveLocalTable('payments', updated);
      return updated;
    });
    if (gymId) {
      invalidateGymCache(gymId, 'members');
      invalidateGymCache(gymId, 'payments');
    }
    triggerSoftHaptic();

    return { member: newMember, payment: newPayment };
  };

  // ==========================================================================
  // ACTION: UPDATE MEMBER (Optimistic UI with automatic rollback on failure)
  // ==========================================================================
  const updateMember = async (memberId: string, updates: Partial<Member>): Promise<void> => {
    if (!isCloud) {
      throw new Error(getSupabaseConfigIssue() || 'Supabase is not configured.');
    }

    const sanitizedUpdates: Partial<Member> = {
      ...updates,
      ...(updates.member_name !== undefined ? { member_name: sanitizeText(updates.member_name, 120) } : {}),
      ...(updates.phone !== undefined ? { phone: sanitizeText(updates.phone, 20) } : {}),
      ...(updates.address !== undefined ? { address: sanitizeText(updates.address, 240) } : {}),
      ...(updates.notes !== undefined ? { notes: sanitizeText(updates.notes, 500) } : {})
    };

    const prevSnapshot = members;
    setMembers((prev) => prev.map((m) => (m.id === memberId ? { ...m, ...sanitizedUpdates } : m)));

    const { error: updErr } = await supabase
      .from('members')
      .update({
        member_name: sanitizedUpdates.member_name,
        phone: sanitizedUpdates.phone,
        email: sanitizedUpdates.email,
        gender: sanitizedUpdates.gender,
        batch: sanitizedUpdates.batch,
        height: sanitizedUpdates.height,
        weight: sanitizedUpdates.weight,
        address: sanitizedUpdates.address,
        notes: sanitizedUpdates.notes
      })
      .eq('id', memberId);

    if (updErr) {
      setMembers(prevSnapshot);
      throw new Error(getUserFriendlyErrorMessage(updErr, 'Unable to update member. Please try again.'));
    }

    const updated = prevSnapshot.map((m) => (m.id === memberId ? { ...m, ...sanitizedUpdates } : m));
    saveLocalTable('members', updated);
    if (gymId) {
      invalidateGymCache(gymId, 'members');
    }
    triggerSoftHaptic();
  };

  // ==========================================================================
  // ACTION: DELETE MEMBER
  // ==========================================================================
  const deleteMember = async (memberId: string): Promise<void> => {
    if (!isCloud) {
      throw new Error(getSupabaseConfigIssue() || 'Supabase is not configured.');
    }
    const memberToDelete = members.find((m) => m.id === memberId);

    // Snapshot member data onto existing payments before deletion
    // This guarantees payments retain member details even after member deletion
    const { error: snapErr } = await supabase
      .from('payments')
      .update({
        member_name: memberToDelete?.member_name,
        member_phone: memberToDelete?.phone,
        batch: memberToDelete?.batch,
        plan_name: memberToDelete?.plan_name
      })
      .eq('member_id', memberId);
    if (snapErr && !String(snapErr.message || '').includes('column')) {
      console.warn('Payment snapshot notice:', snapErr.message);
    }

    // 1. Try secure Supabase RPC delete_gym_member first (atomic transaction)
    let rpcSucceeded = false;
    try {
      const { data: rpcResult, error: rpcErr } = await supabase.rpc('delete_gym_member', {
        p_member_id: memberId
      });
      if (!rpcErr && rpcResult === true) {
        rpcSucceeded = true;
      } else if (rpcErr && rpcErr.message && !rpcErr.message.includes('function') && !rpcErr.message.includes('does not exist')) {
        throw rpcErr;
      }
    } catch (err: any) {
      if (err.message && !err.message.includes('function') && !err.message.includes('does not exist')) {
        throw new Error(getUserFriendlyErrorMessage(err, 'Unable to delete member. Please try again.'));
      }
    }

    if (!rpcSucceeded) {
      // 2. Direct deletion with strict error handling and verification
      // CRITICAL BUSINESS RULE: Historical income/payment records must NEVER be deleted.
      // Unlink payments from member (set member_id = null) so payments are permanently preserved.
      const { error: unlinkErr } = await supabase
        .from('payments')
        .update({ member_id: null, membership_id: null })
        .eq('member_id', memberId);
      if (unlinkErr) {
        throw new Error(getUserFriendlyErrorMessage(unlinkErr, 'Unable to preserve payment history while deleting member.'));
      }

      // Delete dependent memberships
      const { error: memshipErr } = await supabase
        .from('memberships')
        .delete()
        .eq('member_id', memberId);
      if (memshipErr) {
        throw new Error(getUserFriendlyErrorMessage(memshipErr, 'Unable to remove memberships for this member.'));
      }

      // Delete attendance
      const { error: attDelErr } = await supabase
        .from('gym_attendance')
        .delete()
        .eq('member_id', memberId);
      if (attDelErr && !isMissingTableError(attDelErr)) {
        throw new Error(getUserFriendlyErrorMessage(attDelErr, 'Unable to remove attendance records for this member.'));
      }

      // Delete member record and demand returning deleted row id for verification
      const { data: deletedRows, error: memErr } = await supabase
        .from('members')
        .delete()
        .eq('id', memberId)
        .select('id');

      if (memErr) {
        console.error('Failed to delete member from Supabase:', memErr);
        throw new Error(getUserFriendlyErrorMessage(memErr, 'Unable to delete member. Please try again.'));
      }

      // Verify that row was actually deleted in database
      if (!deletedRows || deletedRows.length === 0) {
        const { data: existingRow } = await supabase
          .from('members')
          .select('id')
          .eq('id', memberId)
          .maybeSingle();

        if (existingRow) {
          throw new Error('You do not have permission to delete this member.');
        }
      }
    }

    // Update frontend state immediately without requiring page refresh
    // Remove member from active members list
    setMembers((prev) => {
      const updated = prev.filter((m) => m.id !== memberId);
      saveLocalTable('members', updated);
      return updated;
    });

    // CRITICAL BUSINESS RULE: PRESERVE ALL PAYMENTS PERMANENTLY!
    // Historical payments are financial accounting records and must NEVER be deleted.
    // Preserving all payment records ensures lifetime, monthly, and daily collections remain 100% intact.
    setPayments((prev) => {
      const updated = prev.map((p) => {
        if (p.member_id === memberId) {
          return {
            ...p,
            member_id: null,
            member_name: p.member_name || memberToDelete?.member_name || 'Member',
            member_phone: p.member_phone || memberToDelete?.phone || '',
            batch: p.batch || memberToDelete?.batch || 'morning',
            plan_name: p.plan_name || memberToDelete?.plan_name || 'Standard Pass',
            membership_start_date: p.membership_start_date || memberToDelete?.membership_start_date,
            membership_expiry_date: p.membership_expiry_date || memberToDelete?.membership_expiry_date
          };
        }
        return p;
      });
      saveLocalTable('payments', updated);
      return updated;
    });

    if (gymId) {
      invalidateGymCache(gymId, 'members');
    }

    triggerSoftHaptic();
  };

  // ==========================================================================
  // ACTION: RENEW MEMBER
  // ==========================================================================
  const renewMember = async (data: {
    memberId: string;
    planId: string;
    planName: string;
    startDate: string;
    expiryDate: string;
    membershipFee: number;
    discount: number;
    amountPaid: number;
    dueAmount: number;
    paymentMode: PaymentMode;
    notes?: string;
  }): Promise<{ member: Member; payment: Payment }> => {
    const member = members.find((m) => m.id === data.memberId);
    if (!member) throw new Error('Member not found');

    const newMembershipId = generateUUID();
    const paymentId = generateUUID();
    const receiptNumber = generateReceiptNumber();
    const netPayable = Math.max(0, data.membershipFee - data.discount);

    const newPayment: Payment = {
      id: paymentId,
      gym_id: gymId,
      member_id: member.id,
      member_name: member.member_name,
      member_phone: member.phone,
      batch: member.batch,
      plan_name: data.planName,
      membership_id: newMembershipId,
      receipt_number: receiptNumber,
      admission_amount: 0,
      membership_fee: data.membershipFee,
      amount_payable: netPayable,
      discount: data.discount,
      amount_paid: data.amountPaid,
      due_amount: data.dueAmount,
      payment_mode: data.paymentMode,
      payment_date: new Date().toISOString(),
      type: 'renewal',
      notes: data.notes || '',
      created_at: new Date().toISOString(),
      membership_start_date: data.startDate,
      membership_expiry_date: data.expiryDate
    };

    const daysRemaining = getDaysRemaining(data.expiryDate, TODAY_ISO);
    let newStatus: MemberStatus = 'active';
    if (daysRemaining < 0) newStatus = 'expired';
    else if (daysRemaining <= (currentGym?.expiry_alert_days || 7)) newStatus = 'expiring_soon';
    else if (data.dueAmount > 0) newStatus = 'payment_due';

    const updatedMember: Member = {
      ...member,
      membership_id: newMembershipId,
      plan_id: data.planId,
      plan_name: data.planName,
      membership_start_date: data.startDate,
      membership_expiry_date: data.expiryDate,
      total_amount_payable: (member.total_amount_payable || 0) + netPayable,
      total_amount_paid: (member.total_amount_paid || 0) + data.amountPaid,
      total_due_amount: data.dueAmount,
      status: newStatus,
      updated_at: new Date().toISOString()
    };

    if (!isCloud) {
      throw new Error(getSupabaseConfigIssue() || 'Supabase is not configured.');
    }
    if (!gymId) {
      throw new Error('Gym ID is not available. Please wait for your gym to load or refresh.');
    }

    // Archive old active memberships
    const { error: archiveErr } = await supabase
      .from('memberships')
      .update({ status: 'renewed' })
      .eq('member_id', member.id)
      .eq('status', 'active');

    if (archiveErr) {
      throw new Error(getUserFriendlyErrorMessage(archiveErr, 'Unable to update existing membership. Please try again.'));
    }

    // Insert new membership
    const { error: memshipErr } = await supabase.from('memberships').insert({
      id: newMembershipId,
      gym_id: gymId,
      member_id: member.id,
      plan_id: data.planId,
      plan_name: data.planName,
      start_date: data.startDate,
      expiry_date: data.expiryDate,
      status: 'active'
    });

    if (memshipErr) {
      console.error('Failed to insert renewed membership into Supabase:', memshipErr);
      throw new Error(getUserFriendlyErrorMessage(memshipErr, 'Unable to renew membership. Please try again.'));
    }

    // Update Member status
    const { error: memErr } = await supabase
      .from('members')
      .update({ status: newStatus })
      .eq('id', member.id);

    if (memErr) {
      console.error('Failed to update member status in Supabase:', memErr);
      throw new Error(getUserFriendlyErrorMessage(memErr, 'Unable to update member status. Please try again.'));
    }

    // Insert Payment with snapshot data
    const { error: payErr } = await insertPaymentRecord(newPayment);

    if (payErr) {
      console.error('Failed to insert renewal payment into Supabase:', payErr);
      throw new Error(getUserFriendlyErrorMessage(payErr, 'Unable to record renewal payment. Please try again.'));
    }

    setMembers((prev) => {
      const updated = prev.map((m) => (m.id === member.id ? updatedMember : m));
      saveLocalTable('members', updated);
      return updated;
    });
    setPayments((prev) => {
      const updated = [newPayment, ...prev];
      saveLocalTable('payments', updated);
      return updated;
    });
    if (gymId) {
      invalidateGymCache(gymId, 'members');
      invalidateGymCache(gymId, 'payments');
    }
    triggerSoftHaptic();

    return { member: updatedMember, payment: newPayment };
  };

  // ==========================================================================
  // ACTION: COLLECT DUE PAYMENT
  // ==========================================================================
  const collectDuePayment = async (data: {
    memberId: string;
    amount: number;
    paymentMode: PaymentMode;
    notes?: string;
  }): Promise<Payment> => {
    const member = members.find((m) => m.id === data.memberId);
    if (!member) throw new Error('Member not found');

    const paymentId = generateUUID();
    const receiptNumber = generateReceiptNumber();
    const currentDue = member.total_due_amount || 0;
    const remainingDue = Math.max(0, currentDue - data.amount);

    const newPayment: Payment = {
      id: paymentId,
      gym_id: gymId,
      member_id: member.id,
      member_name: member.member_name,
      member_phone: member.phone,
      batch: member.batch,
      plan_name: member.plan_name,
      membership_id: member.membership_id,
      receipt_number: receiptNumber,
      admission_amount: 0,
      membership_fee: data.amount,
      amount_payable: data.amount,
      discount: 0,
      amount_paid: data.amount,
      due_amount: remainingDue,
      payment_mode: data.paymentMode,
      payment_date: new Date().toISOString(),
      type: 'due_clearance',
      notes: data.notes || 'Pending balance cleared',
      created_at: new Date().toISOString(),
      membership_start_date: member.membership_start_date,
      membership_expiry_date: member.membership_expiry_date
    };

    // Calculate new member status
    let newStatus = member.status;
    if (member.membership_expiry_date) {
      const days = getDaysRemaining(member.membership_expiry_date, TODAY_ISO);
      if (days < 0) newStatus = 'expired';
      else if (days <= (currentGym?.expiry_alert_days || 7)) newStatus = 'expiring_soon';
      else if (remainingDue === 0) newStatus = 'active';
    }

    const updatedMember: Member = {
      ...member,
      total_amount_paid: (member.total_amount_paid || 0) + data.amount,
      total_due_amount: remainingDue,
      status: newStatus,
      updated_at: new Date().toISOString()
    };

    if (!isCloud) {
      throw new Error(getSupabaseConfigIssue() || 'Supabase is not configured.');
    }
    if (!gymId) {
      throw new Error('Gym ID is not available. Please wait for your gym to load or refresh.');
    }

    const { error: payErr } = await insertPaymentRecord(newPayment);

    if (payErr) {
      console.error('Failed to insert due payment into Supabase:', payErr);
      throw new Error(getUserFriendlyErrorMessage(payErr, 'Unable to record payment. Please try again.'));
    }

    const { error: memErr } = await supabase
      .from('members')
      .update({ status: newStatus })
      .eq('id', member.id);

    if (memErr) {
      console.error('Failed to update member status in Supabase:', memErr);
      throw new Error(getUserFriendlyErrorMessage(memErr, 'Unable to update member status. Please try again.'));
    }

    setMembers((prev) => {
      const updated = prev.map((m) => (m.id === member.id ? updatedMember : m));
      saveLocalTable('members', updated);
      return updated;
    });
    setPayments((prev) => {
      const updated = [newPayment, ...prev];
      saveLocalTable('payments', updated);
      return updated;
    });
    if (gymId) {
      invalidateGymCache(gymId, 'members');
      invalidateGymCache(gymId, 'payments');
    }
    triggerSoftHaptic();

    return newPayment;
  };

  // ==========================================================================
  // ACTION: PLANS MANAGEMENT
  // ==========================================================================
  const addMembershipPlan = async (plan: Omit<MembershipPlan, 'id' | 'gym_id'>): Promise<void> => {
    const newPlanId = generateUUID();
    const newPlan: MembershipPlan = {
      ...plan,
      id: newPlanId,
      gym_id: gymId,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };

    if (!isCloud) {
      throw new Error(getSupabaseConfigIssue() || 'Supabase is not configured.');
    }
    if (!gymId) {
      throw new Error('Gym ID is not available. Please wait for your gym to load or refresh.');
    }
    const { data: persistedPlan, error: planErr } = await supabase
      .from('membership_plans')
      .insert(newPlan)
      .select()
      .single();
    if (planErr) {
      console.error('Failed to insert membership plan into Supabase:', planErr);
      throw new Error(getUserFriendlyErrorMessage(planErr, 'Unable to create membership plan. Please try again.'));
    }

    const storedPlan = (persistedPlan as MembershipPlan) || newPlan;
    setPlans((prev) => {
      const updated = [storedPlan, ...prev];
      saveLocalTable('plans', updated);
      return updated;
    });
    if (gymId) {
      invalidateGymCache(gymId, 'plans');
    }
    triggerSoftHaptic();
  };

  const updateMembershipPlan = async (id: string, updates: Partial<MembershipPlan>): Promise<void> => {
    if (!isCloud) {
      throw new Error(getSupabaseConfigIssue() || 'Supabase is not configured.');
    }
    const prevSnapshot = plans;
    setPlans((prev) => prev.map((p) => (p.id === id ? { ...p, ...updates } : p)));

    const { error: planErr } = await supabase.from('membership_plans').update(updates).eq('id', id);
    if (planErr) {
      setPlans(prevSnapshot);
      console.error('Failed to update membership plan in Supabase:', planErr);
      throw new Error(getUserFriendlyErrorMessage(planErr, 'Unable to update membership plan. Please try again.'));
    }
    const updated = prevSnapshot.map((p) => (p.id === id ? { ...p, ...updates } : p));
    saveLocalTable('plans', updated);
    if (gymId) {
      invalidateGymCache(gymId, 'plans');
    }
    triggerSoftHaptic();
  };

  const deleteMembershipPlan = async (id: string): Promise<void> => {
    if (!isCloud) {
      throw new Error(getSupabaseConfigIssue() || 'Supabase is not configured.');
    }
    const prevSnapshot = plans;
    setPlans((prev) => prev.filter((p) => p.id !== id));

    const { error: planErr } = await supabase.from('membership_plans').delete().eq('id', id);
    if (planErr) {
      setPlans(prevSnapshot);
      console.error('Failed to delete membership plan in Supabase:', planErr);
      throw new Error(getUserFriendlyErrorMessage(planErr, 'Unable to delete membership plan. Please try again.'));
    }
    const updated = prevSnapshot.filter((p) => p.id !== id);
    saveLocalTable('plans', updated);
    if (gymId) {
      invalidateGymCache(gymId, 'plans');
    }
    triggerSoftHaptic();
  };

  // ==========================================================================
  // ACTION: TEMPLATES MANAGEMENT (Optimistic UI with rollback)
  // ==========================================================================
  const saveTemplate = async (templateId: string, newContent: string): Promise<void> => {
    if (!isCloud) {
      throw new Error(getSupabaseConfigIssue() || 'Supabase is not configured.');
    }
    const prevSnapshot = templates;
    setTemplates((prev) => prev.map((t) => (t.id === templateId ? { ...t, template_content: newContent } : t)));

    const { error: tplErr } = await supabase
      .from('whatsapp_templates')
      .update({ template_content: newContent })
      .eq('id', templateId);

    if (tplErr) {
      setTemplates(prevSnapshot);
      throw new Error(getUserFriendlyErrorMessage(tplErr, 'Unable to save template. Please try again.'));
    }

    const updated = prevSnapshot.map((t) => (t.id === templateId ? { ...t, template_content: newContent } : t));
    saveLocalTable('templates', updated);
    triggerSoftHaptic();
  };

  // ==========================================================================
  // ACTION: NOTIFICATIONS (Acknowledge -> Delete from Supabase ONLY after owner opens/acknowledges)
  // ==========================================================================
  const acknowledgeNotification = useCallback(
    async (id: string): Promise<void> => {
      if (!id) return;

      // Dynamic client-side member alerts (expiring / due)
      if (id.startsWith('notif_')) {
        setNotifications((prev) => prev.filter((n) => n.id !== id));
        if (gymId) {
          try {
            const storedKey = `gymstax_${gymId}_cleared_member_notifs`;
            const existingRaw = localStorage.getItem(storedKey);
            const existing: string[] = existingRaw ? JSON.parse(existingRaw) : [];
            const merged = Array.from(new Set([...existing, id]));
            localStorage.setItem(storedKey, JSON.stringify(merged));
          } catch {
            // ignore storage errors
          }
        }
        return;
      }

      // Database-backed notifications (admin broadcasts, renewals, platform alerts)
      if (gymId) {
        addPendingAckId(gymId, id);
      }

      setDbNotifications((prev) => prev.filter((n) => n.id !== id));
      setNotifications((prev) => prev.filter((n) => n.id !== id));

      if (isCloud && gymId) {
        await acknowledgeAndDeleteNotification(gymId, id);
      }
      triggerSoftHaptic();
    },
    [gymId, isCloud]
  );

  const markNotificationRead = (id: string) => {
    void acknowledgeNotification(id);
  };

  const clearAllNotifications = async () => {
    // 1. Instantly clear UI state
    const currentMemberNotifIds = notifications.filter((n) => n.id.startsWith('notif_')).map((n) => n.id);
    setNotifications([]);
    setDbNotifications([]);

    // 2. Persist cleared dynamic member notification IDs in local storage
    if (gymId && currentMemberNotifIds.length > 0) {
      try {
        const storedKey = `gymstax_${gymId}_cleared_member_notifs`;
        const existingRaw = localStorage.getItem(storedKey);
        const existing: string[] = existingRaw ? JSON.parse(existingRaw) : [];
        const merged = Array.from(new Set([...existing, ...currentMemberNotifIds]));
        localStorage.setItem(storedKey, JSON.stringify(merged));
      } catch (e) {
        console.warn('LocalStorage cleared notifs update error:', e);
      }
    }

    // 3. Delete database notifications from Supabase (enforced by RLS is_gym_owner(gym_id))
    if (isCloud && gymId) {
      try {
        // Try calling RPC clear_gym_notifications first
        const { error: rpcErr } = await supabase.rpc('clear_gym_notifications', { p_gym_id: gymId });
        if (rpcErr) {
          // Fallback to direct DELETE
          await supabase.from('gymstax_notifications').delete().eq('gym_id', gymId);
        }
      } catch (err) {
        console.warn('Database clear notifications error:', err);
      }
    }
  };

  // ==========================================================================
  // ACTION: ATTENDANCE MANAGEMENT
  // ==========================================================================
  const todayStr = getTodayDateString();

  const isMemberCheckedInToday = (memberId: string): boolean => {
    return attendance.some(
      (a) => a.member_id === memberId && (a.attendance_date === todayStr || (a.check_in_time && a.check_in_time.startsWith(todayStr)))
    );
  };

  const todayAttendanceList = useMemo(() => {
    return attendance.filter(
      (a) => a.attendance_date === todayStr || (a.check_in_time && a.check_in_time.startsWith(todayStr))
    );
  }, [attendance, todayStr]);

  const todayAttendanceCount = todayAttendanceList.length;

  const checkInMember = async (memberId: string, batch?: Batch, notes?: string): Promise<AttendanceRecord> => {
    const member = members.find((m) => m.id === memberId);
    if (!member) {
      throw new Error('Member not found.');
    }

    // Check if already checked in today
    const existing = attendance.find(
      (a) => a.member_id === memberId && (a.attendance_date === todayStr || (a.check_in_time && a.check_in_time.startsWith(todayStr)))
    );
    if (existing) {
      return existing;
    }

    const newAttId = generateUUID();
    const nowIso = new Date().toISOString();
    const effectiveBatch = batch || member.batch || 'morning';

    const newRecord: AttendanceRecord = {
      id: newAttId,
      gym_id: gymId,
      member_id: memberId,
      attendance_date: todayStr,
      check_in_time: nowIso,
      batch: effectiveBatch,
      notes: notes || '',
      created_at: nowIso,
      member_name: member.member_name,
      member_phone: member.phone,
      member_batch: member.batch
    };

    if (!isCloud) {
      throw new Error(getSupabaseConfigIssue() || 'Supabase is not configured.');
    }

    const prevAtt = attendance;
    setAttendance((prev) => [newRecord, ...prev]);

    const { error: attErr } = await supabase.from('gym_attendance').insert({
      id: newAttId,
      gym_id: gymId,
      member_id: memberId,
      attendance_date: todayStr,
      check_in_time: nowIso,
      batch: effectiveBatch,
      notes: notes || ''
    });

    if (attErr) {
      setAttendance(prevAtt);
      throw new Error(getUserFriendlyErrorMessage(attErr, 'Unable to check in member. Please try again.'));
    }

    saveLocalTable('attendance', [newRecord, ...prevAtt]);
    triggerSoftHaptic();
    return newRecord;
  };

  const checkOutMember = async (attendanceId: string): Promise<void> => {
    if (!isCloud) {
      throw new Error(getSupabaseConfigIssue() || 'Supabase is not configured.');
    }
    const nowIso = new Date().toISOString();
    const prevAtt = attendance;
    setAttendance((prev) => prev.map((a) => (a.id === attendanceId ? { ...a, check_out_time: nowIso } : a)));

    const { error: attErr } = await supabase
      .from('gym_attendance')
      .update({ check_out_time: nowIso })
      .eq('id', attendanceId);

    if (attErr) {
      setAttendance(prevAtt);
      throw new Error(getUserFriendlyErrorMessage(attErr, 'Unable to check out member. Please try again.'));
    }

    saveLocalTable('attendance', prevAtt.map((a) => (a.id === attendanceId ? { ...a, check_out_time: nowIso } : a)));
    triggerSoftHaptic();
  };

  const deleteAttendance = async (attendanceId: string): Promise<void> => {
    if (!isCloud) {
      throw new Error(getSupabaseConfigIssue() || 'Supabase is not configured.');
    }
    const prevAtt = attendance;
    setAttendance((prev) => prev.filter((a) => a.id !== attendanceId));

    const { error: attErr } = await supabase.from('gym_attendance').delete().eq('id', attendanceId);
    if (attErr) {
      setAttendance(prevAtt);
      throw new Error(getUserFriendlyErrorMessage(attErr, 'Unable to delete attendance record. Please try again.'));
    }

    saveLocalTable('attendance', prevAtt.filter((a) => a.id !== attendanceId));
    triggerSoftHaptic();
  };

  // ==========================================================================
  // ACTION: EXPENSE TRACKER (Optimistic UI with rollback)
  // ==========================================================================
  const addExpense = async (data: Omit<Expense, 'id' | 'gym_id' | 'created_at'>): Promise<Expense> => {
    if (!isCloud) {
      throw new Error(getSupabaseConfigIssue() || 'Supabase is not configured.');
    }
    if (!gymId) {
      throw new Error('Gym ID is not available. Please wait for your gym to load or refresh.');
    }

    const newId = generateUUID();
    const nowIso = new Date().toISOString();
    const newRecord: Expense = {
      ...data,
      title: sanitizeText(data.title, 120),
      notes: data.notes ? sanitizeText(data.notes, 300) : undefined,
      id: newId,
      gym_id: gymId,
      created_at: nowIso
    };

    const prevExpenses = expenses;
    setExpenses((prev) => [newRecord, ...prev]);

    const { error: expErr } = await supabase.from('gym_expenses').insert(newRecord);
    if (expErr) {
      setExpenses(prevExpenses);
      throw new Error(getUserFriendlyErrorMessage(expErr, 'Unable to record expense. Please try again.'));
    }

    saveLocalTable('expenses', [newRecord, ...prevExpenses]);
    triggerSoftHaptic();
    return newRecord;
  };

  const deleteExpense = async (expenseId: string): Promise<void> => {
    if (!isCloud) {
      throw new Error(getSupabaseConfigIssue() || 'Supabase is not configured.');
    }
    const prevExpenses = expenses;
    setExpenses((prev) => prev.filter((e) => e.id !== expenseId));

    const { error: expErr } = await supabase.from('gym_expenses').delete().eq('id', expenseId);
    if (expErr) {
      setExpenses(prevExpenses);
      throw new Error(getUserFriendlyErrorMessage(expErr, 'Unable to delete expense. Please try again.'));
    }

    saveLocalTable('expenses', prevExpenses.filter((e) => e.id !== expenseId));
    triggerSoftHaptic();
  };

  // ==========================================================================
  // ACTION: BULK IMPORT MEMBERS (Batch SQL RPC with bounded concurrency fallback)
  // ==========================================================================
  const bulkImportMembers = async (
    membersList: Array<{
      name: string;
      phone: string;
      gender?: Gender;
      batch?: Batch;
      planName?: string;
      joiningDate?: string;
    }>
  ): Promise<{ imported: number; errors: string[] }> => {
    if (!isCloud) {
      throw new Error(getSupabaseConfigIssue() || 'Supabase is not configured.');
    }
    if (!gymId) {
      throw new Error('Gym ID is not available. Please wait for your gym to load or refresh.');
    }

    const sanitizedPayload = membersList.map((item) => ({
      name: sanitizeText(item.name, 120),
      phone: sanitizeText(item.phone, 20),
      gender: item.gender || 'male',
      batch: item.batch || 'morning',
      planName: item.planName ? sanitizeText(item.planName, 100) : '',
      joiningDate: item.joiningDate || TODAY_ISO
    }));

    // Primary: Single transactional SQL RPC in chunks of 100
    const { data: rpcRes, error: rpcErr } = await supabase.rpc('bulk_import_members', {
      p_gym_id: gymId,
      p_members: sanitizedPayload
    });

    if (!rpcErr && rpcRes) {
      await fetchData();
      return {
        imported: Number(rpcRes.imported) || 0,
        errors: Array.isArray(rpcRes.errors) ? rpcRes.errors : []
      };
    }

    const rpcMsg = String(rpcErr?.message || '').toLowerCase();
    if (rpcErr && !rpcMsg.includes('function') && !rpcMsg.includes('does not exist') && !rpcMsg.includes('could not find')) {
      throw new Error(getUserFriendlyErrorMessage(rpcErr, 'Unable to bulk import members.'));
    }

    // Fallback: bounded concurrency (2 workers)
    let imported = 0;
    const errors: string[] = [];

    await runWithConcurrency(sanitizedPayload, 2, async (item) => {
      if (!item.name || !item.phone) {
        errors.push(`Row missing name or phone: ${JSON.stringify(item)}`);
        return;
      }
      try {
        const matchedPlan =
          plans.find((p) => p.name.toLowerCase() === (item.planName || '').toLowerCase()) ||
          plans[0];

        if (!matchedPlan) {
          errors.push(`Cannot import ${item.name}: create at least one membership plan first.`);
          return;
        }

        const planFee = Number(matchedPlan.price);
        const durationMonths = matchedPlan.duration_months;
        const durationDays = matchedPlan.duration_days;
        const jDate = item.joiningDate || TODAY_ISO;
        const expDate = calculateExpiryDate(jDate, durationMonths, durationMonths > 0 ? 0 : durationDays);

        await addMember({
          name: item.name,
          phone: item.phone,
          gender: item.gender || 'male',
          batch: item.batch || 'morning',
          planId: matchedPlan.id,
          admissionFee: 0,
          membershipFee: planFee,
          discount: 0,
          amountPaid: planFee,
          paymentMode: 'cash',
          startDate: jDate,
          expiryDate: expDate
        });
        imported += 1;
      } catch (err: any) {
        errors.push(`Failed to import ${item.name}: ${err.message || 'Error'}`);
      }
    });

    return { imported, errors };
  };

  // ==========================================================================
  // COMPUTED REAL-TIME METRICS
  // ==========================================================================
  const metrics = useMemo(() => {
    const todayStr = getTodayDateString();
    const monthPrefix = todayStr.slice(0, 7);

    const totalMembers = members.length;
    const activeMembers = members.filter((m) => m.status === 'active').length;
    const expiringSoonMembers = members.filter((m) => m.status === 'expiring_soon').length;
    const expiredMembers = members.filter((m) => m.status === 'expired').length;
    const paymentDueMembers = members.filter((m) => (m.total_due_amount || 0) > 0).length;

    // Today's payments
    const todayPayments = payments.filter((p) => (p.payment_date || '').startsWith(todayStr));
    const todayCollectionTotal = todayPayments.reduce((s, p) => s + (Number(p.amount_paid) || 0), 0);
    const todayPaymentsCount = todayPayments.length;
    const todayCash = todayPayments
      .filter((p) => p.payment_mode === 'cash')
      .reduce((s, p) => s + (Number(p.amount_paid) || 0), 0);
    const todayOnline = todayPayments
      .filter((p) => p.payment_mode === 'online')
      .reduce((s, p) => s + (Number(p.amount_paid) || 0), 0);

    // Month's collection
    const monthPayments = payments.filter((p) => (p.payment_date || '').startsWith(monthPrefix));
    const monthCollectionTotal = monthPayments.reduce((s, p) => s + (Number(p.amount_paid) || 0), 0);

    // Total outstanding due amount across all gym members
    const totalPendingFees = members.reduce((s, m) => s + (Number(m.total_due_amount) || 0), 0);

    // Inactive members count (members absent 7+ days)
    const sevenDaysAgoDate = new Date();
    sevenDaysAgoDate.setDate(sevenDaysAgoDate.getDate() - 7);
    const sevenDaysAgoStr = sevenDaysAgoDate.toISOString().slice(0, 10);

    const inactiveMembersCount = members.filter((m) => {
      if (m.status === 'expired') return false;
      const memberAtt = attendance.filter((a) => a.member_id === m.id);
      if (memberAtt.length === 0) {
        return (m.joining_date || '') <= sevenDaysAgoStr;
      }
      const latestDate = memberAtt.reduce((latest, a) => (a.attendance_date > latest ? a.attendance_date : latest), '');
      return latestDate <= sevenDaysAgoStr;
    }).length;

    // Expense & Net Profit metrics
    const todayExpenses = expenses.filter((e) => (e.expense_date || '').startsWith(todayStr));
    const todayExpenseTotal = todayExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);

    const monthExpenses = expenses.filter((e) => (e.expense_date || '').startsWith(monthPrefix));
    const monthExpenseTotal = monthExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
    const netMonthProfit = monthCollectionTotal - monthExpenseTotal;

    return {
      totalMembers,
      activeMembers,
      expiringSoonMembers,
      expiredMembers,
      paymentDueMembers,
      todayCollectionTotal,
      todayPaymentsCount,
      todayCash,
      todayOnline,
      totalPendingFees,
      monthCollectionTotal,
      todayAttendanceCount,
      inactiveMembersCount,
      todayExpenseTotal,
      monthExpenseTotal,
      netMonthProfit
    };
  }, [members, payments, attendance, expenses, todayAttendanceCount]);

  return (
    <GymContext.Provider
      value={{
        members,
        plans,
        payments,
        templates,
        attendance,
        expenses,
        notifications,
        incomingNotifications: dbNotifications,
        notificationSyncMode,
        isDataLoading,
        dataError,
        refreshData: fetchData,
        syncNotifications,
        activeTab,
        setActiveTab,
        addMember,
        updateMember,
        deleteMember,
        renewMember,
        collectDuePayment,
        checkInMember,
        checkOutMember,
        deleteAttendance,
        isMemberCheckedInToday,
        todayAttendanceList,
        todayAttendanceCount,
        addExpense,
        deleteExpense,
        bulkImportMembers,
        saveTemplate,
        addMembershipPlan,
        updateMembershipPlan,
        deleteMembershipPlan,
        markNotificationRead,
        acknowledgeNotification,
        clearAllNotifications,
        metrics
      }}
    >
      {children}
    </GymContext.Provider>
  );
};

export const useGym = () => {
  const context = useContext(GymContext);
  if (!context) {
    throw new Error('useGym must be used within a GymProvider');
  }
  return context;
};
