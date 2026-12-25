import React, { useState } from 'react';
import { useGym } from '../context/GymContext';
import { useAuth } from '../context/AuthContext';
import { AppNotification, Member } from '../types';
import {
  Users,
  Clock,
  AlertCircle,
  MessageCircle,
  ChevronRight,
  CheckCircle2,
  Calendar,
  Loader2,
  Banknote,
  Globe,
  TrendingUp,
  UserPlus,
  CreditCard,
  Layers,
  Megaphone,
  Bell
} from 'lucide-react';
import {
  formatDisplayDate,
  formatDisplayDateTime,
  getDaysRemaining,
  TODAY_ISO,
  isExpired
} from '../utils/dateUtils';
import { TodayCollectionModal } from '../components/dashboard/TodayCollectionModal';
import { WhatsAppQuickSendModal } from '../components/dashboard/WhatsAppQuickSendModal';
import { DashboardSkeleton } from '../components/common/Skeleton';
import { NotificationReaderModal } from '../components/common/NotificationReaderModal';

interface DashboardViewProps {
  onOpenAddMember: () => void;
  onOpenCollectPayment: () => void;
  onOpenAddPlan: () => void;
  onOpenMemberProfile: (member: Member) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  onOpenAddMember,
  onOpenCollectPayment,
  onOpenAddPlan,
  onOpenMemberProfile
}) => {
  const { currentGym } = useAuth();
  const {
    members,
    plans,
    metrics,
    incomingNotifications,
    acknowledgeNotification,
    isDataLoading,
    dataError,
    refreshData,
    setActiveTab
  } = useGym();

  const [showTodayCollectionModal, setShowTodayCollectionModal] = useState(false);
  const [showWhatsAppModal, setShowWhatsAppModal] = useState(false);
  const [selectedMemberForAction, setSelectedMemberForAction] = useState<Member | null>(null);
  const [whatsappTemplateKey, setWhatsappTemplateKey] = useState<any>('expiry_reminder');
  const [readingNotification, setReadingNotification] = useState<AppNotification | null>(null);

  // Identify members requiring urgent attention (expiring soon, expired, or overdue)
  const expiringMembers = members.filter((m) => {
    if (!m.membership_expiry_date) return false;
    const days = getDaysRemaining(m.membership_expiry_date, TODAY_ISO);
    return days >= 0 && days <= (currentGym?.expiry_alert_days || 7);
  });

  const expiredMembers = members.filter((m) => {
    if (!m.membership_expiry_date) return false;
    return isExpired(m.membership_expiry_date, TODAY_ISO);
  });

  const dueMembers = members.filter((m) => Number(m.total_due_amount || 0) > 0);

  const attentionRequiredMembers = [
    ...expiringMembers.map((m) => ({
      member: m,
      badge: getDaysRemaining(m.membership_expiry_date!, TODAY_ISO) === 0
        ? 'Expires Today'
        : `Expires in ${getDaysRemaining(m.membership_expiry_date!, TODAY_ISO)}d`,
      badgeColor: 'bg-amber-100 text-amber-900 border-amber-200',
      template: 'expiry_reminder' as const
    })),
    ...expiredMembers.map((m) => ({
      member: m,
      badge: 'Expired',
      badgeColor: 'bg-rose-100 text-rose-800 border-rose-200',
      template: 'expired_notice' as const
    })),
    ...dueMembers.map((m) => ({
      member: m,
      badge: `Due ₹${(m.total_due_amount || 0).toLocaleString('en-IN')}`,
      badgeColor: 'bg-orange-100 text-orange-900 border-orange-200',
      template: 'due_reminder' as const
    }))
  ];

  // Unique list capped at top 6
  const uniqueAttentionList = Array.from(
    new Map(attentionRequiredMembers.map((item) => [item.member.id, item])).values()
  ).slice(0, 6);

  const handleOpenWhatsAppForMember = (member: Member, templateKey: any) => {
    setSelectedMemberForAction(member);
    setWhatsappTemplateKey(templateKey);
    setShowWhatsAppModal(true);
  };

  if (isDataLoading) {
    return <DashboardSkeleton />;
  }

  const weekday = new Intl.DateTimeFormat('en-IN', { weekday: 'long' }).format(new Date());
  const todayFormatted = `${weekday}, ${formatDisplayDate(TODAY_ISO)}`;

  return (
    <div className="space-y-4">
      {/* Network Alert */}
      {dataError && (
        <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-amber-600" />
            <span>{dataError}</span>
          </div>
          <button
            onClick={refreshData}
            className="px-3 py-1.5 bg-amber-200 hover:bg-amber-300 font-bold rounded-xl text-xs transition-colors cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* INCOMING ADMIN & PLATFORM NOTIFICATIONS (Deleted from Supabase ONLY after owner opens/acknowledges) */}
      {incomingNotifications.length > 0 && (
        <section
          aria-label="Incoming Platform Notifications"
          className="space-y-2 animate-in fade-in slide-in-from-top-2 duration-200"
        >
          <div className="flex items-center justify-between px-1">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-brand-700">
              <Megaphone className="w-3.5 h-3.5 text-brand-600" />
              <span>Platform Announcements ({incomingNotifications.length})</span>
            </span>
            <span className="text-[11px] text-slate-500">Open or acknowledge to dismiss</span>
          </div>

          <div className="space-y-2">
            {incomingNotifications.slice(0, 3).map((notif) => (
              <div
                key={notif.id}
                className="p-3.5 sm:p-4 rounded-2xl bg-gradient-to-r from-indigo-50 via-white to-slate-50 border border-brand-200 shadow-soft-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div
                  onClick={() => {
                    setReadingNotification(notif);
                    void acknowledgeNotification(notif.id);
                  }}
                  className="flex items-start gap-3 min-w-0 flex-1 cursor-pointer"
                >
                  <div className="p-2 rounded-xl bg-brand-100 text-brand-700 shrink-0 mt-0.5">
                    {notif.type === 'broadcast' ? (
                      <Megaphone className="w-4 h-4" />
                    ) : (
                      <Bell className="w-4 h-4" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center flex-wrap gap-2">
                      <h4 className="font-extrabold text-xs sm:text-sm text-slate-900 truncate">
                        {notif.title}
                      </h4>
                      <span className="text-[10px] font-semibold text-slate-400">
                        {formatDisplayDateTime(notif.created_at)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 line-clamp-2 mt-0.5 leading-snug">
                      {notif.message}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                  <button
                    type="button"
                    onClick={() => {
                      setReadingNotification(notif);
                      void acknowledgeNotification(notif.id);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition shadow-xs cursor-pointer"
                  >
                    Open &amp; Read
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void acknowledgeNotification(notif.id);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 border border-slate-200 hover:border-emerald-200 text-xs font-bold transition cursor-pointer"
                    title="Acknowledge notification"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Acknowledge</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}


      {/* FIRST-TIME EMPTY STATE: NO MEMBERSHIP PLANS YET */}
      {plans.length === 0 && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Layers className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-extrabold text-amber-900">No Membership Plans Configured</p>
              <p className="text-[11px] text-amber-700 mt-0.5">
                Create your gym&apos;s membership tiers before enrolling members.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('plans')}
            className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold shrink-0 cursor-pointer transition"
          >
            Create Plans
          </button>
        </div>
      )}

      {/* PRIMARY QUICK ACTION BUTTONS */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <button
          onClick={onOpenAddMember}
          className="p-3 sm:p-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 shadow-sm active:scale-95 transition-all cursor-pointer"
        >
          <UserPlus className="w-4 h-4" />
          <span>Add Member</span>
        </button>

        <button
          onClick={onOpenCollectPayment}
          className="p-3 sm:p-3.5 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold text-xs flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 shadow-sm active:scale-95 transition-all cursor-pointer"
        >
          <CreditCard className="w-4 h-4" />
          <span>Collect Payment</span>
        </button>

        <button
          onClick={onOpenAddPlan}
          className="p-3 sm:p-3.5 rounded-2xl bg-amber-600 hover:bg-amber-500 text-white font-extrabold text-xs flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 shadow-sm active:scale-95 transition-all cursor-pointer"
        >
          <Layers className="w-4 h-4" />
          <span>Add Plan</span>
        </button>
      </div>

      {/* 1. TODAY'S COLLECTION HERO CARD */}
      <div
        onClick={() => setShowTodayCollectionModal(true)}
        className="p-4 sm:p-5 rounded-2xl bg-slate-900 text-white shadow-soft cursor-pointer hover:bg-slate-850 transition-colors"
      >
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Today&apos;s Collection
          </span>
          <span className="text-[11px] font-semibold text-slate-300 hover:text-white flex items-center gap-0.5">
            View Ledger <ChevronRight className="w-3 h-3" />
          </span>
        </div>

        <div className="flex items-baseline justify-between mt-2">
          <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-white">
            ₹{metrics.todayCollectionTotal.toLocaleString('en-IN')}
          </h2>
          <span className="text-xs font-semibold text-slate-300 bg-slate-800 px-2.5 py-1 rounded-lg border border-slate-700">
            {metrics.todayPaymentsCount} payment{metrics.todayPaymentsCount !== 1 ? 's' : ''}
          </span>
        </div>

        {/* Minimal Mode Breakdown */}
        <div className="flex items-center space-x-4 mt-3 pt-3 border-t border-slate-800 text-xs text-slate-400">
          <div className="flex items-center space-x-1.5">
            <Banknote className="w-3.5 h-3.5 text-emerald-400" />
            <span>Cash: <strong className="text-white">₹{metrics.todayCash.toLocaleString('en-IN')}</strong></span>
          </div>
          <div className="flex items-center space-x-1.5">
            <Globe className="w-3.5 h-3.5 text-blue-400" />
            <span>Online: <strong className="text-white">₹{metrics.todayOnline.toLocaleString('en-IN')}</strong></span>
          </div>
        </div>
      </div>

      {/* 2. THE 4 BALANCED METRIC CARDS (2x2 GRID) */}
      <div className="grid grid-cols-2 gap-3">
        {/* Card 1: Members */}
        <div
          onClick={() => setActiveTab('members')}
          className="p-4 bg-white rounded-2xl border border-slate-200 shadow-soft-sm hover:border-slate-300 cursor-pointer transition-all"
        >
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Members</span>
            <Users className="w-4 h-4 text-brand-600" />
          </div>
          <div className="mt-2">
            <div className="text-2xl font-black text-slate-900">
              {metrics.activeMembers} <span className="text-xs font-bold text-emerald-700">Active</span>
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {metrics.totalMembers} total enrolled
            </p>
          </div>
        </div>

        {/* Card 2: Monthly Collection */}
        <div
          onClick={() => setActiveTab('payments')}
          className="p-4 bg-white rounded-2xl border border-slate-200 shadow-soft-sm hover:border-slate-300 cursor-pointer transition-all"
        >
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">This Month</span>
            <TrendingUp className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="mt-2">
            <div className="text-2xl font-black text-slate-900">
              ₹{metrics.monthCollectionTotal.toLocaleString('en-IN')}
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Month to date revenue
            </p>
          </div>
        </div>

        {/* Card 3: Expiring Soon */}
        <div
          onClick={() => setActiveTab('members')}
          className="p-4 bg-white rounded-2xl border border-slate-200 shadow-soft-sm hover:border-slate-300 cursor-pointer transition-all"
        >
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700">Expiring Soon</span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-2">
            <div className="text-2xl font-black text-amber-600">
              {metrics.expiringSoonMembers} <span className="text-xs font-bold text-slate-700">Members</span>
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Next {currentGym?.expiry_alert_days || 7} days
            </p>
          </div>
        </div>

        {/* Card 4: Total Due */}
        <div
          onClick={() => setActiveTab('payments')}
          className="p-4 bg-white rounded-2xl border border-slate-200 shadow-soft-sm hover:border-slate-300 cursor-pointer transition-all"
        >
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[10px] font-bold uppercase tracking-wider text-rose-700">Total Due</span>
            <AlertCircle className="w-4 h-4 text-rose-600" />
          </div>
          <div className="mt-2">
            <div className="text-2xl font-black text-rose-600">
              ₹{metrics.totalPendingFees.toLocaleString('en-IN')}
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {metrics.paymentDueMembers} member{metrics.paymentDueMembers !== 1 ? 's' : ''} with balance
            </p>
          </div>
        </div>
      </div>

      {/* 3. URGENT REMINDERS (ACTION REQUIRED) */}
      <div className="space-y-2.5 pt-1">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
            Action Required
          </h3>
          <span className="text-[11px] text-slate-400">
            {uniqueAttentionList.length > 0
              ? `${uniqueAttentionList.length} alert${uniqueAttentionList.length > 1 ? 's' : ''}`
              : 'All clear'}
          </span>
        </div>

        {uniqueAttentionList.length === 0 ? (
          <div className="p-5 bg-white rounded-2xl border border-slate-200 text-center text-xs space-y-1">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 mx-auto" />
            <p className="font-bold text-slate-800">
              {members.length === 0 ? 'No members enrolled yet' : 'All memberships and dues are up to date'}
            </p>
            <p className="text-slate-400 text-[11px]">
              {members.length === 0
                ? 'Your dashboard starts at zero. Enroll your first member once membership plans are configured.'
                : 'Members expiring soon or with pending dues will automatically appear here.'}
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {uniqueAttentionList.map(({ member, badge, badgeColor, template }) => (
              <div
                key={member.id}
                className="bg-white p-3 rounded-2xl border border-slate-200 flex items-center justify-between shadow-soft-sm hover:shadow-soft transition-all"
              >
                <div
                  onClick={() => onOpenMemberProfile(member)}
                  className="cursor-pointer min-w-0 flex-1 pr-2"
                >
                  <div className="flex items-center space-x-2">
                    <span className="font-extrabold text-xs text-slate-900 truncate">
                      {member.member_name}
                    </span>
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold border ${badgeColor}`}>
                      {badge}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {member.batch.toUpperCase()} • {member.plan_name || 'Standard Plan'}
                  </p>
                </div>

                <button
                  onClick={() => handleOpenWhatsAppForMember(member, template)}
                  className="flex items-center space-x-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs shrink-0 active:scale-95 transition-all min-h-[38px] cursor-pointer"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>WhatsApp</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* TODAY'S COLLECTION BREAKDOWN MODAL */}
      {showTodayCollectionModal && (
        <TodayCollectionModal
          isOpen={showTodayCollectionModal}
          onClose={() => setShowTodayCollectionModal(false)}
        />
      )}

      {/* WHATSAPP MODAL */}
      {showWhatsAppModal && selectedMemberForAction && (
        <WhatsAppQuickSendModal
          member={selectedMemberForAction}
          defaultTemplateKey={whatsappTemplateKey}
          isOpen={showWhatsAppModal}
          onClose={() => {
            setShowWhatsAppModal(false);
            setSelectedMemberForAction(null);
          }}
        />
      )}

      {/* INCOMING NOTIFICATION READER MODAL */}
      <NotificationReaderModal
        notification={readingNotification}
        isOpen={!!readingNotification}
        onClose={() => setReadingNotification(null)}
      />
    </div>
  );
};
