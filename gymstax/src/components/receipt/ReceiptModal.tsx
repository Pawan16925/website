import React, { useState, useEffect } from 'react';
import { Payment, Member } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useGym } from '../../context/GymContext';
import { useToast } from '../../context/ToastContext';
import { triggerSoftHaptic } from '../../utils/haptics';
import { supabase } from '../../lib/supabase';
import {
  X,
  Share2,
  Download,
  CheckCircle2,
  Dumbbell,
  MessageCircle,
  Loader2,
  Copy,
  Link2,
  ExternalLink,
  User,
  Layers,
  CreditCard,
  Calendar,
  Phone
} from 'lucide-react';
import { formatDisplayDate, formatDisplayDateTime } from '../../utils/dateUtils';
import { downloadReceiptPDF } from '../../utils/pdfReceipt';
import { openWhatsAppChat, replacePlaceholders, sendAutomaticWhatsAppReceipt } from '../../utils/whatsapp';
import { getMemberPortalUrl } from '../../utils/portal';
import { useAccessibleModal } from '../../hooks/useAccessibleModal';

interface ReceiptModalProps {
  payment: Payment | null;
  member?: Partial<Member> | null;
  isOpen: boolean;
  onClose: () => void;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({
  payment,
  member,
  isOpen,
  onClose
}) => {
  const { currentGym, isCloudConnected } = useAuth();
  const { templates, members } = useGym();
  const { showToast } = useToast();
  const [copied, setCopied] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);

  // Local state for on-demand fetch if member record is not in context
  const [fetchedMember, setFetchedMember] = useState<Partial<Member> | null>(null);
  const [fetchedMembership, setFetchedMembership] = useState<any | null>(null);
  const [isLoadingDetails, setIsLoadingDetails] = useState<boolean>(false);

  useAccessibleModal(isOpen && !!payment, onClose);

  // If member or plan details are not present locally, fetch from Supabase
  useEffect(() => {
    if (!isOpen || !payment) return;

    const existingMember = member || members.find((m) => m.id === payment.member_id);
    const hasFullData =
      existingMember?.member_name ||
      (payment.member_name && payment.plan_name && payment.membership_start_date);

    if (!hasFullData && payment.member_id && isCloudConnected) {
      let isMounted = true;
      setIsLoadingDetails(true);

      (async () => {
        try {
          const { data: mData } = await supabase
            .from('members')
            .select('*')
            .eq('id', payment.member_id)
            .maybeSingle();

          let msData = null;
          if (payment.membership_id) {
            const { data } = await supabase
              .from('memberships')
              .select('*')
              .eq('id', payment.membership_id)
              .maybeSingle();
            msData = data;
          } else {
            const { data } = await supabase
              .from('memberships')
              .select('*')
              .eq('member_id', payment.member_id)
              .order('created_at', { ascending: false })
              .limit(1)
              .maybeSingle();
            msData = data;
          }

          if (isMounted) {
            if (mData) setFetchedMember(mData);
            if (msData) setFetchedMembership(msData);
          }
        } catch (err) {
          console.warn('Error fetching payment member details:', err);
        } finally {
          if (isMounted) setIsLoadingDetails(false);
        }
      })();

      return () => {
        isMounted = false;
      };
    }
  }, [isOpen, payment, member, members, isCloudConnected]);

  if (!isOpen || !payment) return null;

  const gymName = currentGym?.gym_name || 'GymStax Fitness';

  // Resolved member & membership information
  const foundInMembers = members.find((m) => m.id === (member?.id || payment.member_id));
  const effectiveMember = member || foundInMembers || fetchedMember;
  const effectiveMemberName =
    payment.member_name || effectiveMember?.member_name || 'Gym Member';
  const effectiveMemberPhone =
    payment.member_phone || effectiveMember?.phone || 'N/A';
  const effectiveBatch =
    payment.batch || effectiveMember?.batch || 'Morning';
  const effectivePlanName =
    payment.plan_name ||
    fetchedMembership?.plan_name ||
    effectiveMember?.plan_name ||
    'Standard Pass';
  const effectiveStartDate =
    payment.membership_start_date ||
    fetchedMembership?.start_date ||
    effectiveMember?.membership_start_date ||
    effectiveMember?.joining_date ||
    payment.payment_date;
  const effectiveExpiryDate =
    payment.membership_expiry_date ||
    fetchedMembership?.expiry_date ||
    effectiveMember?.membership_expiry_date ||
    effectiveMember?.joining_date ||
    payment.payment_date;

  // Find member portal URL
  const portalToken = effectiveMember?.portal_token || foundInMembers?.portal_token;
  const portalUrl = portalToken ? getMemberPortalUrl(portalToken) : '';

  const modalAdmission = Number(payment.admission_amount || 0);
  const modalDiscount = Number(payment.discount || 0);
  const modalPaid = Number(payment.amount_paid || 0);
  const modalDue = Number(payment.due_amount || 0);
  let modalMembership = Number(payment.membership_fee || 0);
  let modalPayable = Number(payment.amount_payable || 0);

  if (modalMembership <= 0) {
    if (modalPayable > 0) {
      modalMembership = Math.max(0, modalPayable + modalDiscount - modalAdmission);
    } else if (modalPaid > 0) {
      modalMembership = Math.max(0, modalPaid + modalDue + modalDiscount - modalAdmission);
    }
    if (modalMembership <= 0) modalMembership = modalPaid || modalPayable;
  }
  if (modalPayable <= 0) {
    modalPayable = Math.max(0, modalMembership + modalAdmission - modalDiscount);
    if (modalPayable <= 0 && modalPaid > 0) modalPayable = modalPaid + modalDue;
  }

  const handleWhatsAppSend = () => {
    triggerSoftHaptic();
    const receiptTemplate = templates.find((t) => t.template_key === 'receipt')?.template_content;
    const sent = sendAutomaticWhatsAppReceipt({
      member: effectiveMember || {
        member_name: effectiveMemberName,
        phone: effectiveMemberPhone,
        batch: effectiveBatch as any,
        portal_token: portalToken
      },
      payment: {
        ...payment,
        member_name: effectiveMemberName,
        member_phone: effectiveMemberPhone,
        batch: effectiveBatch as any,
        plan_name: effectivePlanName,
        membership_start_date: effectiveStartDate,
        membership_expiry_date: effectiveExpiryDate,
        amount_paid: modalPaid,
        due_amount: modalDue
      },
      gymName,
      template: receiptTemplate,
      portalUrl
    });

    if (!sent) {
      showToast({
        type: 'error',
        title: 'Missing Phone Number',
        message: 'Member phone number not found or invalid.'
      });
    }
  };

  const handleDownloadPDF = async () => {
    if (isDownloading) return;
    setIsDownloading(true);
    triggerSoftHaptic();
    try {
      const enrichedPaymentForPdf: Payment = {
        ...payment,
        member_name: effectiveMemberName,
        member_phone: effectiveMemberPhone,
        batch: effectiveBatch as any,
        plan_name: effectivePlanName,
        membership_start_date: effectiveStartDate,
        membership_expiry_date: effectiveExpiryDate,
        amount_paid: modalPaid,
        due_amount: modalDue,
        amount_payable: modalPayable,
        membership_fee: modalMembership
      };

      const filename = await downloadReceiptPDF(
        enrichedPaymentForPdf,
        effectiveMember || undefined,
        currentGym,
        portalUrl
      );
      showToast({
        type: 'success',
        title: 'File downloaded successfully',
        message: filename
      });
    } catch (err: any) {
      showToast({
        type: 'error',
        title: 'Download Failed',
        message: err?.message || 'Unable to generate receipt PDF.'
      });
    } finally {
      setIsDownloading(false);
    }
  };

  const handleCopyReceiptText = () => {
    triggerSoftHaptic();
    const summary = `*${gymName} — PAYMENT RECEIPT*\nReceipt: ${payment.receipt_number}\nMember: ${effectiveMemberName}\nPhone: ${effectiveMemberPhone}\nPlan: ${effectivePlanName}\nValid: ${formatDisplayDate(effectiveStartDate)} to ${formatDisplayDate(effectiveExpiryDate)}\nAmount Paid: ₹${modalPaid} via ${(payment.payment_mode || 'cash').toUpperCase()}\nTotal Payable: ₹${modalPayable}\nDue Amount: ₹${modalDue}${portalUrl ? `\n\nMember Portal: ${portalUrl}` : ''}`;
    navigator.clipboard.writeText(summary);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    showToast({
      type: 'info',
      title: 'Copied to Clipboard',
      message: 'Payment details copied'
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Payment Receipt Details"
        className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-100 overflow-hidden flex flex-col max-h-[92vh]"
      >
        {/* Header */}
        <div className="p-4 sm:p-5 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white flex items-center justify-between border-b border-white/10 shrink-0">
          <div className="flex items-center space-x-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-brand-600 to-indigo-500 flex items-center justify-center shadow-md">
              <Dumbbell className="w-4 h-4 text-white" />
            </div>
            <div>
              <h3 className="font-extrabold text-sm text-white leading-tight">Payment Details</h3>
              <p className="text-[11px] text-slate-400">{payment.receipt_number}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-xl hover:bg-white/10 text-slate-400 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3.5">
          {isLoadingDetails && (
            <div className="py-2 px-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-500 text-xs flex items-center justify-center space-x-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-brand-600" />
              <span>Loading complete member details...</span>
            </div>
          )}

          {/* Main Success Badge */}
          <div className="text-center py-2.5 bg-emerald-50 rounded-2xl border border-emerald-100 p-4">
            <CheckCircle2 className="w-7 h-7 text-emerald-600 mx-auto mb-1" />
            <p className="text-xs font-bold text-emerald-800">Payment Processed Successfully</p>
            <p className="text-2xl font-black text-slate-900 mt-1">
              ₹{Number(modalPaid).toLocaleString('en-IN')}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              via {(payment.payment_mode || 'cash').toUpperCase()} • {formatDisplayDate(payment.payment_date)}
            </p>
          </div>

          {/* 1. MEMBER SECTION */}
          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/90 space-y-2 text-xs">
            <div className="flex items-center space-x-2 pb-1.5 border-b border-slate-200">
              <User className="w-3.5 h-3.5 text-slate-600" />
              <span className="font-extrabold text-slate-800 uppercase tracking-wider text-[11px]">Member</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-slate-500 font-semibold">Member Name</span>
              <span className="font-extrabold text-slate-900">{effectiveMemberName}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-slate-500 font-semibold">Phone Number</span>
              <span className="font-bold text-slate-900">{effectiveMemberPhone}</span>
            </div>
          </div>

          {/* 2. MEMBERSHIP SECTION */}
          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/90 space-y-2 text-xs">
            <div className="flex items-center space-x-2 pb-1.5 border-b border-slate-200">
              <Layers className="w-3.5 h-3.5 text-indigo-600" />
              <span className="font-extrabold text-indigo-900 uppercase tracking-wider text-[11px]">Membership</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-slate-500 font-semibold">Plan Name</span>
              <span className="font-extrabold text-indigo-700">{effectivePlanName}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-slate-500 font-semibold">Valid From</span>
              <span className="font-bold text-slate-900">{formatDisplayDate(effectiveStartDate)}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-slate-500 font-semibold">Valid Until / Expiry</span>
              <span className="font-bold text-slate-900">{formatDisplayDate(effectiveExpiryDate)}</span>
            </div>
          </div>

          {/* 3. PAYMENT SECTION */}
          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/90 space-y-1.5 text-xs">
            <div className="flex items-center justify-between pb-1.5 border-b border-slate-200">
              <div className="flex items-center space-x-2">
                <CreditCard className="w-3.5 h-3.5 text-emerald-600" />
                <span className="font-extrabold text-emerald-900 uppercase tracking-wider text-[11px]">Payment</span>
              </div>
              <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${modalDue > 0 ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-800'}`}>
                {modalDue > 0 ? `Due: ₹${modalDue.toLocaleString('en-IN')}` : 'Paid'}
              </span>
            </div>
            <div className="flex justify-between items-center text-slate-600">
              <span>Payment Date</span>
              <span className="font-bold text-slate-900">{formatDisplayDate(payment.payment_date)}</span>
            </div>
            <div className="flex justify-between items-center text-slate-600">
              <span>Payment Mode</span>
              <span className="font-bold uppercase text-slate-900">{payment.payment_mode || 'CASH'}</span>
            </div>
            {modalAdmission > 0 && (
              <div className="flex justify-between items-center text-slate-600">
                <span>Admission Amount</span>
                <span>₹{modalAdmission.toLocaleString('en-IN')}</span>
              </div>
            )}
            <div className="flex justify-between items-center text-slate-600">
              <span>Membership Fee</span>
              <span>₹{modalMembership.toLocaleString('en-IN')}</span>
            </div>
            {modalDiscount > 0 && (
              <div className="flex justify-between items-center text-emerald-600 font-semibold">
                <span>Discount</span>
                <span>-₹{modalDiscount.toLocaleString('en-IN')}</span>
              </div>
            )}
            <div className="flex justify-between items-center text-slate-900 font-bold pt-1 border-t border-slate-200">
              <span>Total Payable</span>
              <span>₹{modalPayable.toLocaleString('en-IN')}</span>
            </div>
            <div className="flex justify-between items-center text-emerald-700 font-bold">
              <span>Amount Paid</span>
              <span>₹{modalPaid.toLocaleString('en-IN')}</span>
            </div>
            <div className="flex justify-between items-center text-rose-600 font-bold pt-1 border-t border-slate-200">
              <span>Due Amount</span>
              <span>₹{modalDue.toLocaleString('en-IN')}</span>
            </div>
          </div>

          {/* Member Portal Link Box */}
          {portalUrl && (
            <div className="p-3.5 rounded-2xl bg-indigo-50/80 border border-indigo-100 flex items-center justify-between text-xs">
              <div className="flex items-center space-x-2.5">
                <div className="p-2 rounded-xl bg-indigo-100 text-indigo-700">
                  <Link2 className="w-4 h-4" />
                </div>
                <div>
                  <span className="font-bold text-indigo-950 block text-xs">Member Portal Pass</span>
                  <span className="text-[10px] text-indigo-600 block">Personalized link for member</span>
                </div>
              </div>
              <div className="flex items-center space-x-1.5">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(portalUrl);
                    showToast({
                      type: 'info',
                      title: 'Link Copied',
                      message: 'Member portal URL copied to clipboard.'
                    });
                  }}
                  className="px-2.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-[11px] transition-colors cursor-pointer"
                >
                  Copy Link
                </button>
                <a
                  href={portalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-1.5 rounded-xl bg-white border border-indigo-200 text-indigo-700 hover:bg-indigo-100 transition-colors"
                  title="Open Portal"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center gap-2 shrink-0">
          <button
            onClick={handleWhatsAppSend}
            className="flex-1 py-3 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center space-x-1.5 shadow-md shadow-emerald-600/30 active:scale-95 transition-all cursor-pointer"
          >
            <MessageCircle className="w-4 h-4" />
            <span>Send WhatsApp</span>
          </button>

          <button
            onClick={handleDownloadPDF}
            disabled={isDownloading}
            className="py-3 px-3 rounded-xl bg-brand-600 hover:bg-brand-500 text-white font-bold text-xs flex items-center justify-center space-x-1.5 shadow-md shadow-brand-600/30 active:scale-95 transition-all cursor-pointer"
            title="Download PDF"
          >
            {isDownloading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            <span className="hidden sm:inline">PDF</span>
          </button>

          <button
            onClick={handleCopyReceiptText}
            className="p-3 rounded-xl bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 active:scale-95 transition-all cursor-pointer"
            title="Copy Text"
          >
            <Copy className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
