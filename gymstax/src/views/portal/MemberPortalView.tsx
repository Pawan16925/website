import React, { useState, useEffect, useCallback } from 'react';
import { supabase, isSupabaseConfigured, getSupabaseConfigIssue } from '../../lib/supabase';
import { MemberPortalData } from '../../types';
import { formatDisplayDate } from '../../utils/dateUtils';
import { generateReceiptPDF } from '../../utils/pdfReceipt';
import { getMemberPortalUrl } from '../../utils/portal';
import { getUserFriendlyErrorMessage } from '../../utils/errorHandler';
import { PortalSkeleton } from '../../components/common/Skeleton';
import {
  Dumbbell,
  ShieldCheck,
  Calendar,
  CreditCard,
  Download,
  MessageCircle,
  Phone,
  MapPin,
  Clock,
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Share2,
  Copy,
  Check,
  Sunrise,
  Sun,
  Sunset,
  Moon,
  Sparkles,
  ArrowUpRight,
  Receipt
} from 'lucide-react';

interface MemberPortalViewProps {
  token: string;
}

export const MemberPortalView: React.FC<MemberPortalViewProps> = ({ token }) => {
  const [data, setData] = useState<MemberPortalData | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [copiedUpi, setCopiedUpi] = useState<boolean>(false);
  const [downloadingReceiptId, setDownloadingReceiptId] = useState<string | null>(null);

  // Dynamic in-browser metadata management: remove social preview images on member portal routes
  useEffect(() => {
    const metaSelectors = [
      'meta[property="og:image"]',
      'meta[property="og:image:url"]',
      'meta[property="og:image:secure_url"]',
      'meta[property="og:image:type"]',
      'meta[property="og:image:width"]',
      'meta[property="og:image:height"]',
      'meta[name="twitter:image"]',
      'meta[name="twitter:image:src"]'
    ];

    const removedNodes: { parent: Node; node: Node; nextSibling: Node | null }[] = [];

    metaSelectors.forEach((selector) => {
      document.querySelectorAll(selector).forEach((el) => {
        if (el.parentNode) {
          removedNodes.push({ parent: el.parentNode, node: el, nextSibling: el.nextSibling });
          el.parentNode.removeChild(el);
        }
      });
    });

    const originalTitle = document.title;
    document.title = 'GymStax — Member Portal';

    return () => {
      document.title = originalTitle;
      removedNodes.forEach(({ parent, node, nextSibling }) => {
        try {
          parent.insertBefore(node, nextSibling);
        } catch {
          // ignore cleanup error
        }
      });
    };
  }, []);

  const [isNotFound, setIsNotFound] = useState<boolean>(false);

  const fetchPortalData = useCallback(
    async (isMountedCheck: () => boolean = () => true) => {
      if (!isSupabaseConfigured()) {
        if (isMountedCheck()) {
          setIsNotFound(false);
          setErrorMsg(getSupabaseConfigIssue() || 'Supabase is not configured.');
          setIsLoading(false);
        }
        return;
      }

      setIsLoading(true);
      setErrorMsg('');
      setIsNotFound(false);

      const cleanToken = token.trim();

      try {
        // 1. Primary: Secure Supabase RPC get_member_portal_data
        const { data: rpcData, error: rpcError } = await supabase.rpc(
          'get_member_portal_data',
          { p_token: cleanToken }
        );

        if (!rpcError) {
          if (rpcData && rpcData.member) {
            if (isMountedCheck()) {
              setData(rpcData as MemberPortalData);
            }
            return;
          }
          // RPC succeeded and explicitly returned null (pass not found)
          if (isMountedCheck()) {
            setIsNotFound(true);
            setErrorMsg('Invalid or expired membership pass.');
          }
          return;
        }

        // Only fall back to direct query if the RPC function does not exist
        const rpcMsg = String(rpcError.message || '').toLowerCase();
        if (!rpcMsg.includes('function') && !rpcMsg.includes('does not exist') && !rpcMsg.includes('could not find')) {
          throw rpcError;
        }

        // 2. Secondary: Direct Supabase query if RPC is not present
        const { data: memberRows, error: memErr } = await supabase
          .from('members')
          .select('*')
          .or(`portal_token.eq.${cleanToken},id.eq.${cleanToken}`)
          .limit(1);

        if (memErr) throw memErr;

        if (memberRows && memberRows.length > 0) {
          const directMember = memberRows[0];
          const { data: gymRows, error: gymErr } = await supabase
            .from('gyms')
            .select('gym_name, address, phone, upi_id')
            .eq('id', directMember.gym_id)
            .limit(1);

          if (gymErr) throw gymErr;

          const directGym = gymRows?.[0] || {
            gym_name: 'GymStax Fitness',
            address: 'Fitness Center',
            phone: '',
            upi_id: ''
          };

          const { data: payRows, error: payErr } = await supabase
            .from('payments')
            .select('*')
            .eq('member_id', directMember.id)
            .order('payment_date', { ascending: false });

          if (payErr) throw payErr;

          const { data: memshipRows, error: msErr } = await supabase
            .from('memberships')
            .select('*')
            .eq('member_id', directMember.id)
            .order('expiry_date', { ascending: false });

          if (msErr) throw msErr;

          const activeMemship = memshipRows?.[0];
          const totalPaid = (payRows || []).reduce((sum, p) => sum + (Number(p.amount_paid) || 0), 0);
          const totalDue = (payRows || []).reduce((sum, p) => sum + (Number(p.due_amount) || 0), 0);

          const rawPhone = directMember.phone || '';
          const masked =
            rawPhone.length >= 10
              ? `${rawPhone.slice(0, 3)}*****${rawPhone.slice(-2)}`
              : '***';

          const resolvedData: MemberPortalData = {
            member: {
              id: directMember.id,
              member_name: directMember.member_name,
              member_id: directMember.member_id,
              masked_phone: masked,
              batch: directMember.batch || 'morning',
              gender: directMember.gender || 'male',
              status: directMember.status || 'active',
              joining_date: directMember.joining_date,
              plan_name: activeMemship?.plan_name || 'Standard Pass',
              membership_start_date: activeMemship?.start_date || directMember.joining_date,
              membership_expiry_date: activeMemship?.expiry_date || directMember.joining_date,
              total_amount_paid: totalPaid,
              total_due_amount: totalDue
            },
            gym: directGym,
            payments: (payRows || []).map((p) => ({
              id: p.id,
              receipt_number: p.receipt_number,
              amount_paid: p.amount_paid,
              payment_mode: p.payment_mode,
              payment_date: p.payment_date,
              type: p.type || 'fee',
              membership_start_date: p.membership_start_date,
              membership_expiry_date: p.membership_expiry_date,
              plan_name: p.plan_name,
              due_amount: p.due_amount || 0
            })),
            memberships: (memshipRows || []).map((m) => ({
              id: m.id,
              plan_name: m.plan_name,
              start_date: m.start_date,
              expiry_date: m.expiry_date,
              status: m.status
            }))
          };

          if (isMountedCheck()) {
            setData(resolvedData);
          }
          return;
        }

        if (isMountedCheck()) {
          setIsNotFound(true);
          setErrorMsg('Invalid or expired membership pass.');
        }
      } catch (err) {
        if (isMountedCheck()) {
          setIsNotFound(false);
          setErrorMsg(getUserFriendlyErrorMessage(err, 'Unable to load membership pass. Please try again.'));
        }
      } finally {
        if (isMountedCheck()) {
          setIsLoading(false);
        }
      }
    },
    [token]
  );

  useEffect(() => {
    let isMounted = true;
    const isMountedCheck = () => isMounted;

    void fetchPortalData(isMountedCheck);

    const handleOnline = () => {
      if (isMounted) void fetchPortalData(isMountedCheck);
    };
    window.addEventListener('gymstax:online', handleOnline);

    return () => {
      isMounted = false;
      window.removeEventListener('gymstax:online', handleOnline);
    };
  }, [fetchPortalData]);

  // Download PDF Receipt for a specific payment
  const handleDownloadPDF = async (payment: any) => {
    if (!data) return;
    setDownloadingReceiptId(payment.id);
    try {
      const doc = await generateReceiptPDF(
        payment,
        {
          id: data.member.id,
          member_name: data.member.member_name,
          member_id: data.member.member_id,
          phone: data.member.masked_phone,
          batch: data.member.batch,
          plan_name: data.member.plan_name,
          membership_start_date: data.member.membership_start_date,
          membership_expiry_date: data.member.membership_expiry_date
        },
        {
          id: 'gym',
          owner_id: 'owner',
          gym_name: data.gym.gym_name,
          address: data.gym.address,
          phone: data.gym.phone,
          upi_id: data.gym.upi_id,
          currency_symbol: '₹',
          expiry_alert_days: 7,
          invoice_prefix: 'GYM',
          created_at: '',
          updated_at: ''
        },
        getMemberPortalUrl(token)
      );
      doc.save(`Receipt_${payment.receipt_number}.pdf`);
    } finally {
      setDownloadingReceiptId(null);
    }
  };

  // WhatsApp Front Desk Chat
  const handleContactWhatsApp = () => {
    if (!data?.gym.phone) return;
    const cleaned = data.gym.phone.replace(/\D/g, '');
    const phoneWithCode = cleaned.length === 10 ? `91${cleaned}` : cleaned;
    const message = encodeURIComponent(
      `Hello ${data.gym.gym_name}, I am ${data.member.member_name} (Member ID: ${data.member.member_id}). I have a query regarding my gym membership pass.`
    );
    window.open(`https://wa.me/${phoneWithCode}?text=${message}`, '_blank', 'noopener,noreferrer');
  };

  // Direct Phone Call
  const handleCallGym = () => {
    if (!data?.gym.phone) return;
    const cleaned = data.gym.phone.replace(/\D/g, '');
    window.location.href = `tel:${cleaned}`;
  };

  // Share / Copy Pass Link
  const handleCopyPassLink = () => {
    const url = getMemberPortalUrl(token) || window.location.href;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    }
  };

  // Copy Gym UPI ID
  const handleCopyUpi = () => {
    if (!data?.gym.upi_id) return;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(data.gym.upi_id);
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 2500);
    }
  };

  // Open Directions in Google Maps
  const handleOpenMaps = () => {
    if (!data?.gym.address) return;
    const query = encodeURIComponent(`${data.gym.gym_name} ${data.gym.address}`);
    window.open(`https://www.google.com/maps/search/?api=1&query=${query}`, '_blank', 'noopener,noreferrer');
  };

  // Calculate Days Remaining & Progress Percentage
  const calculateValidityProgress = () => {
    if (!data?.member.membership_expiry_date) {
      return { daysLeft: 0, percent: 100, isExpired: false, label: 'Standard Pass' };
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const expiry = new Date(data.member.membership_expiry_date);
    expiry.setHours(0, 0, 0, 0);

    const start = data.member.membership_start_date ? new Date(data.member.membership_start_date) : today;
    start.setHours(0, 0, 0, 0);

    const msPerDay = 1000 * 60 * 60 * 24;
    const daysLeft = Math.round((expiry.getTime() - today.getTime()) / msPerDay);
    const totalDays = Math.max(1, Math.round((expiry.getTime() - start.getTime()) / msPerDay));
    const elapsedDays = Math.max(0, Math.round((today.getTime() - start.getTime()) / msPerDay));
    const percent = Math.min(100, Math.max(0, Math.round((elapsedDays / totalDays) * 100)));

    let label = `${daysLeft} Days Remaining`;
    if (daysLeft < 0) {
      label = `Expired ${Math.abs(daysLeft)} days ago`;
    } else if (daysLeft === 0) {
      label = 'Expires Today';
    } else if (daysLeft === 1) {
      label = '1 Day Remaining';
    }

    return {
      daysLeft,
      percent,
      isExpired: daysLeft < 0,
      label
    };
  };

  // Render Batch Icon & Timing
  const renderBatchInfo = (batchName: string) => {
    const b = (batchName || 'morning').toLowerCase();
    if (b.includes('morning')) {
      return {
        icon: <Sunrise className="w-4 h-4 text-amber-500" />,
        label: 'Morning Batch',
        time: '6:00 AM – 11:00 AM'
      };
    }
    if (b.includes('noon')) {
      return {
        icon: <Sun className="w-4 h-4 text-orange-500" />,
        label: 'Afternoon Batch',
        time: '12:00 PM – 4:00 PM'
      };
    }
    if (b.includes('evening')) {
      return {
        icon: <Sunset className="w-4 h-4 text-rose-500" />,
        label: 'Evening Batch',
        time: '5:00 PM – 9:30 PM'
      };
    }
    return {
      icon: <Moon className="w-4 h-4 text-indigo-400" />,
      label: 'Night Batch',
      time: '8:00 PM – 11:00 PM'
    };
  };

  // Status Badge with glowing pulse
  const renderStatusBadge = (status: string) => {
    const s = (status || 'active').toLowerCase();
    switch (s) {
      case 'active':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 shadow-sm backdrop-blur-xs">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>Active Member</span>
          </span>
        );
      case 'expiring_soon':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm backdrop-blur-xs">
            <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping" />
            <span>Expiring Soon</span>
          </span>
        );
      case 'expired':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-rose-500/20 text-rose-300 border border-rose-500/40 shadow-sm backdrop-blur-xs">
            <AlertCircle className="w-3.5 h-3.5 text-rose-400" />
            <span>Pass Expired</span>
          </span>
        );
      case 'payment_due':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm backdrop-blur-xs">
            <Clock className="w-3.5 h-3.5 text-amber-400" />
            <span>Fee Due</span>
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-slate-800 text-slate-300 border border-slate-700">
            {status}
          </span>
        );
    }
  };

  // 1. Loading State Screen
  if (isLoading) {
    return <PortalSkeleton />;
  }

  // 2. Error State Screen
  if (errorMsg || !data) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-4 text-white selection:bg-rose-500 selection:text-white">
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 max-w-sm w-full text-center space-y-5 shadow-2xl shadow-rose-950/30">
          <div className="w-16 h-16 rounded-3xl bg-rose-500/10 border border-rose-500/20 text-rose-400 flex items-center justify-center mx-auto shadow-inner">
            <AlertCircle className="w-8 h-8" />
          </div>
          <div className="space-y-1.5">
            <h3 className="text-lg font-black text-white tracking-tight">
              {isNotFound ? 'Pass Not Found or Expired' : 'Unable to Load Pass'}
            </h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              {isNotFound
                ? 'This membership pass link is invalid, has expired, or the member profile has been updated. Please contact your gym front desk.'
                : errorMsg}
            </p>
          </div>
          <div className="pt-2 flex flex-col gap-2">
            {!isNotFound && (
              <button
                type="button"
                onClick={() => void fetchPortalData()}
                className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>Retry</span>
              </button>
            )}
            <a
              href="https://gym.staxtech.in"
              className="w-full py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition-colors flex items-center justify-center gap-1.5"
            >
              <Dumbbell className="w-4 h-4 text-emerald-400" />
              <span>Go to GymStax Home</span>
            </a>
          </div>
        </div>
      </div>
    );
  }

  const { member, gym, payments } = data;
  const validity = calculateValidityProgress();
  const batchInfo = renderBatchInfo(member.batch);
  const totalPaid = Number(member.total_amount_paid || 0);
  const totalDue = Number(member.total_due_amount || 0);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between antialiased selection:bg-emerald-500 selection:text-white pb-16">
      {/* Top Navbar */}
      <header className="bg-slate-950/80 backdrop-blur-md border-b border-white/5 sticky top-0 z-40 shadow-lg">
        <div className="max-w-xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center space-x-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-emerald-500 to-indigo-600 p-0.5 shrink-0 shadow-md">
              <div className="w-full h-full bg-slate-950 rounded-[10px] flex items-center justify-center">
                <Dumbbell className="w-4 h-4 text-emerald-400" />
              </div>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h1 className="text-xs sm:text-sm font-black text-white truncate tracking-tight">
                  {gym.gym_name}
                </h1>
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              </div>
              <p className="text-[10px] text-slate-400 truncate flex items-center gap-1 mt-0.5">
                <MapPin className="w-2.5 h-2.5 text-slate-500 shrink-0" />
                <span className="truncate">{gym.address}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2 shrink-0">
            <button
              onClick={handleCopyPassLink}
              title="Share Pass"
              className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-white/10 text-slate-300 hover:text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              {copiedLink ? <Check className="w-4 h-4 text-emerald-400" /> : <Share2 className="w-4 h-4" />}
              <span className="hidden sm:inline">{copiedLink ? 'Copied' : 'Share'}</span>
            </button>

            {gym.phone && (
              <button
                onClick={handleContactWhatsApp}
                title="WhatsApp Desk"
                className="py-1.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center space-x-1.5 shadow-md shadow-emerald-600/20 transition-all cursor-pointer"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>WhatsApp</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="max-w-xl mx-auto w-full px-4 pt-5 space-y-4">
        {/* VIP Digital Membership Card */}
        <div className="relative rounded-3xl overflow-hidden shadow-2xl border border-white/10 bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950 text-white p-5 sm:p-6 space-y-5">
          {/* Subtle Ambient Background Glow */}
          <div className="absolute top-0 right-0 w-52 h-52 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute bottom-0 left-0 w-52 h-52 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />

          {/* Card Top: Gym branding & Status Badge */}
          <div className="relative z-10 flex items-start justify-between gap-3">
            <div>
              <span className="text-[10px] font-mono tracking-widest text-emerald-400 uppercase font-black flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-emerald-400" />
                DIGITAL MEMBER PASS
              </span>
              <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight mt-1">
                {member.member_name}
              </h2>
              <div className="flex items-center gap-2 mt-1.5">
                <span className="px-2 py-0.5 rounded-lg bg-white/10 text-white font-mono text-[11px] font-bold border border-white/10">
                  ID: {member.member_id}
                </span>
                <span className="text-xs text-slate-400 font-mono">
                  {member.masked_phone}
                </span>
              </div>
            </div>

            <div className="shrink-0">
              {renderStatusBadge(member.status)}
            </div>
          </div>

          {/* Card Middle: Plan & Batch Details */}
          <div className="relative z-10 grid grid-cols-2 gap-2.5 pt-4 border-t border-white/10">
            <div className="p-3 rounded-2xl bg-white/[0.04] border border-white/5 space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Active Plan
              </span>
              <span className="text-xs sm:text-sm font-black text-white block truncate">
                {member.plan_name || 'Standard Pass'}
              </span>
            </div>

            <div className="p-3 rounded-2xl bg-white/[0.04] border border-white/5 space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Workout Batch
              </span>
              <span className="text-xs sm:text-sm font-black text-white flex items-center gap-1.5 capitalize truncate">
                {batchInfo.icon}
                <span>{member.batch}</span>
              </span>
            </div>
          </div>

          {/* Validity Timeline & Progress Bar */}
          <div className="relative z-10 p-3.5 rounded-2xl bg-slate-950/60 border border-white/10 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-1 text-slate-300 font-bold">
                <Calendar className="w-3.5 h-3.5 text-emerald-400" />
                <span>Validity Period</span>
              </div>
              <span
                className={`text-[11px] font-black px-2 py-0.5 rounded-md ${
                  validity.isExpired
                    ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                    : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                }`}
              >
                {validity.label}
              </span>
            </div>

            {/* Progress Track */}
            <div className="w-full bg-slate-800 rounded-full h-2 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  validity.isExpired
                    ? 'bg-rose-500'
                    : validity.daysLeft <= 7
                    ? 'bg-amber-400'
                    : 'bg-gradient-to-r from-emerald-500 to-indigo-500'
                }`}
                style={{ width: `${validity.percent}%` }}
              />
            </div>

            <div className="flex justify-between text-[11px] text-slate-400 font-mono pt-0.5">
              <span>Start: {formatDisplayDate(member.membership_start_date)}</span>
              <span>Expires: {formatDisplayDate(member.membership_expiry_date)}</span>
            </div>
          </div>

          {/* Card Footer Quick Actions */}
          <div className="relative z-10 pt-1 flex items-center justify-between gap-2">
            {gym.phone && (
              <button
                onClick={handleCallGym}
                className="flex-1 py-2 px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Phone className="w-3.5 h-3.5 text-emerald-400" />
                <span>Call Front Desk</span>
              </button>
            )}

            <button
              onClick={handleOpenMaps}
              className="flex-1 py-2 px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <MapPin className="w-3.5 h-3.5 text-indigo-400" />
              <span>Location</span>
            </button>
          </div>
        </div>

        {/* Financial Overview Card */}
        <div className="grid grid-cols-2 gap-3">
          <div className="p-4 rounded-3xl bg-slate-900 border border-slate-800 shadow-lg space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
              Total Amount Paid
            </span>
            <span className="text-xl sm:text-2xl font-black text-emerald-400 block">
              ₹{totalPaid.toLocaleString('en-IN')}
            </span>
            <span className="text-[10px] text-slate-500 block">All recorded gym payments</span>
          </div>

          <div
            className={`p-4 rounded-3xl border shadow-lg space-y-1 ${
              totalDue > 0
                ? 'bg-gradient-to-br from-slate-900 to-rose-950/40 border-rose-500/30'
                : 'bg-slate-900 border-slate-800'
            }`}
          >
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
              Balance Due
            </span>
            <span
              className={`text-xl sm:text-2xl font-black block ${
                totalDue > 0 ? 'text-rose-400' : 'text-slate-300'
              }`}
            >
              ₹{totalDue.toLocaleString('en-IN')}
            </span>
            <span className="text-[10px] text-slate-500 block">
              {totalDue > 0 ? 'Pending gym fee' : 'Fully cleared / No due'}
            </span>
          </div>
        </div>

        {/* UPI Instant Payment Card (if Due Amount > 0 and gym has UPI) */}
        {totalDue > 0 && gym.upi_id && (
          <div className="p-4 rounded-3xl bg-gradient-to-r from-emerald-950/40 via-slate-900 to-slate-900 border border-emerald-500/30 shadow-lg space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-0.5">
                <span className="text-[10px] font-black uppercase tracking-wider text-emerald-400 flex items-center gap-1">
                  <CreditCard className="w-3.5 h-3.5" />
                  PAY MEMBERSHIP FEE DIRECTLY
                </span>
                <h4 className="text-xs font-bold text-white">
                  Pay ₹{totalDue.toLocaleString('en-IN')} via UPI
                </h4>
              </div>

              <span className="text-xs font-mono px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-bold">
                Instant UPI
              </span>
            </div>

            <div className="p-2.5 rounded-2xl bg-slate-950/80 border border-white/10 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="text-[10px] text-slate-400 block">Gym UPI ID</span>
                <span className="text-xs font-mono font-bold text-white block truncate">
                  {gym.upi_id}
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={handleCopyUpi}
                  className="py-1.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer border border-white/10"
                >
                  {copiedUpi ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedUpi ? 'Copied' : 'Copy'}</span>
                </button>

                <a
                  href={`upi://pay?pa=${encodeURIComponent(gym.upi_id)}&pn=${encodeURIComponent(gym.gym_name)}&am=${totalDue}&cu=INR`}
                  className="py-1.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-1 transition-colors shadow-md"
                >
                  <span>Pay App</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          </div>
        )}

        {/* Payment History & Receipts */}
        <div className="p-5 rounded-3xl bg-slate-900 border border-slate-800 shadow-xl space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <Receipt className="w-4 h-4 text-emerald-400" />
              <h3 className="font-extrabold text-sm text-white tracking-tight">Payment Receipts</h3>
            </div>
            <span className="text-xs text-slate-400 font-mono font-bold">
              {payments.length} {payments.length === 1 ? 'Record' : 'Records'}
            </span>
          </div>

          {payments.length === 0 ? (
            <div className="text-center py-8 text-slate-500 text-xs font-semibold border border-dashed border-slate-800 rounded-2xl">
              No payment receipts recorded yet.
            </div>
          ) : (
            <div className="space-y-2.5">
              {payments.map((p) => {
                const isDownloading = downloadingReceiptId === p.id;
                return (
                  <div
                    key={p.id}
                    className="p-3.5 rounded-2xl bg-slate-950/70 border border-white/5 hover:border-white/10 transition-colors flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-extrabold text-xs text-white truncate">
                          {p.receipt_number}
                        </span>
                        <span className="text-[10px] font-black px-1.5 py-0.5 rounded-md bg-slate-800 text-slate-300 uppercase">
                          {p.payment_mode}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400">
                        {formatDisplayDate(p.payment_date)}
                      </p>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right">
                        <span className="text-sm font-black text-emerald-400 block">
                          ₹{Number(p.amount_paid).toLocaleString('en-IN')}
                        </span>
                        {Number(p.due_amount) > 0 && (
                          <span className="text-[10px] text-rose-400 font-semibold block">
                            Due: ₹{Number(p.due_amount).toLocaleString('en-IN')}
                          </span>
                        )}
                      </div>

                      <button
                        onClick={() => handleDownloadPDF(p)}
                        disabled={isDownloading}
                        title="Download PDF Receipt"
                        className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white transition-colors cursor-pointer border border-white/10"
                      >
                        {isDownloading ? (
                          <Loader2 className="w-4 h-4 text-emerald-400 animate-spin" />
                        ) : (
                          <Download className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Member Profile Details Accordion / Information Card */}
        <div className="p-5 rounded-3xl bg-slate-900 border border-slate-800 shadow-xl space-y-3">
          <h3 className="font-extrabold text-sm text-white tracking-tight flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-indigo-400" />
            <span>Membership Information</span>
          </h3>

          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="p-3 rounded-2xl bg-slate-950/70 border border-white/5 space-y-0.5">
              <span className="text-[10px] uppercase font-bold text-slate-400 block">Member ID</span>
              <span className="font-mono font-bold text-white block">{member.member_id}</span>
            </div>

            <div className="p-3 rounded-2xl bg-slate-950/70 border border-white/5 space-y-0.5">
              <span className="text-[10px] uppercase font-bold text-slate-400 block">Registered Phone</span>
              <span className="font-mono font-bold text-white block">{member.masked_phone}</span>
            </div>

            <div className="p-3 rounded-2xl bg-slate-950/70 border border-white/5 space-y-0.5">
              <span className="text-[10px] uppercase font-bold text-slate-400 block">Enrollment Date</span>
              <span className="font-bold text-white block">{formatDisplayDate(member.joining_date)}</span>
            </div>

            <div className="p-3 rounded-2xl bg-slate-950/70 border border-white/5 space-y-0.5">
              <span className="text-[10px] uppercase font-bold text-slate-400 block">Batch Timing</span>
              <span className="font-bold text-white block">{batchInfo.time}</span>
            </div>
          </div>
        </div>

        {/* Gym Desk Support & Queries */}
        <div className="p-5 rounded-3xl bg-gradient-to-br from-slate-900 to-indigo-950/60 border border-white/10 shadow-xl space-y-3 text-center sm:text-left">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
            <div>
              <h4 className="text-sm font-black text-white">Need help or want to renew?</h4>
              <p className="text-xs text-slate-400 mt-0.5">
                Reach out directly to {gym.gym_name} front desk for plan upgrades, renewals, and workout queries.
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {gym.phone && (
                <button
                  onClick={handleContactWhatsApp}
                  className="py-2 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-1.5 transition-colors shadow-md shadow-emerald-600/20 cursor-pointer"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>WhatsApp</span>
                </button>
              )}

              {gym.phone && (
                <button
                  onClick={handleCallGym}
                  className="py-2 px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold flex items-center gap-1.5 transition-colors border border-white/10 cursor-pointer"
                >
                  <Phone className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Call</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="max-w-xl mx-auto w-full px-4 pt-8 text-center text-xs text-slate-500 space-y-1">
        <div className="flex items-center justify-center gap-1.5 text-slate-400 font-semibold">
          <Dumbbell className="w-3.5 h-3.5 text-emerald-400" />
          <span>GymStax Cloud Member Portal</span>
        </div>
        <p className="text-[10px] text-slate-600">
          Official digital membership pass & verified accounting ledger.
        </p>
      </footer>
    </div>
  );
};
