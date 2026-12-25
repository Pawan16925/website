import React, { useState, useEffect } from 'react';
import { Member, Payment, PaymentMode } from '../../types';
import { useGym } from '../../context/GymContext';
import { useToast } from '../../context/ToastContext';
import { triggerSoftHaptic } from '../../utils/haptics';
import {
  X,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Loader2
} from 'lucide-react';
import { calculateExpiryDate, formatDisplayDate, TODAY_ISO, isExpired } from '../../utils/dateUtils';
import { DateInput } from '../common/DateInput';
import { ReceiptModal } from '../receipt/ReceiptModal';
import { getUserFriendlyErrorMessage } from '../../utils/errorHandler';
import { useAccessibleModal } from '../../hooks/useAccessibleModal';

interface RenewMemberModalProps {
  member: Member | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (payment: Payment) => void;
}

export const RenewMemberModal: React.FC<RenewMemberModalProps> = ({
  member,
  isOpen,
  onClose,
  onSuccess
}) => {
  const { plans, renewMember } = useGym();
  const { showToast } = useToast();

  const [selectedPlanId, setSelectedPlanId] = useState<string>('');
  const [startDate, setStartDate] = useState<string>('');
  const [expiryDate, setExpiryDate] = useState<string>('');
  const [membershipFee, setMembershipFee] = useState<string>('0');
  const [discount, setDiscount] = useState<string>('0');
  const [amountPaid, setAmountPaid] = useState<string>('0');
  const [isManualPayment, setIsManualPayment] = useState<boolean>(false);
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('cash');
  const [notes, setNotes] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  useAccessibleModal(isOpen && !!member && !isSubmitting, onClose);

  const numFee = parseFloat(membershipFee) || 0;
  const numDiscount = parseFloat(discount) || 0;
  const numPaid = parseFloat(amountPaid) || 0;
  const netPayable = Math.max(0, numFee - numDiscount);
  const dueAmount = Math.max(0, netPayable - numPaid);

  const [completedPayment, setCompletedPayment] = useState<Payment | null>(null);

  useEffect(() => {
    if (member) {
      setSelectedPlanId(member.plan_id || plans[0]?.id || '');

      // Next start date: if not expired, extend from existing expiry date; if expired, start today
      let nextStart = TODAY_ISO;
      if (member.membership_expiry_date && !isExpired(member.membership_expiry_date, TODAY_ISO)) {
        nextStart = calculateExpiryDate(member.membership_expiry_date, 0, 2);
      }
      setStartDate(nextStart);

      const plan = plans.find((p) => p.id === member.plan_id) || plans[0];
      if (plan) {
        setMembershipFee(String(Number(plan.price) || 0));
        setDiscount('0');
        setAmountPaid(String(Number(plan.price) || 0));
        setIsManualPayment(false);
        const months = plan.duration_months || 1;
        setExpiryDate(calculateExpiryDate(nextStart, months));
      }
    }
  }, [member, isOpen, plans]);

  useEffect(() => {
    const plan = plans.find((p) => p.id === selectedPlanId);
    if (plan && startDate) {
      const pPrice = Number(plan.price) || 0;
      setMembershipFee(String(pPrice));
      const months = plan.duration_months || 1;
      const newExpiry = calculateExpiryDate(startDate, months);
      setExpiryDate(newExpiry);
      const payable = Math.max(0, pPrice - numDiscount);
      if (!isManualPayment) {
        setAmountPaid(String(payable));
      }
    }
  }, [selectedPlanId, startDate, plans, numDiscount, isManualPayment]);

  if (!isOpen || !member) return null;

  if (completedPayment) {
    return (
      <ReceiptModal
        payment={completedPayment}
        member={member}
        isOpen={true}
        onClose={() => {
          setCompletedPayment(null);
          onClose();
        }}
      />
    );
  }

  const handleRenewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setErrorMsg('');

    const plan = plans.find((p) => p.id === selectedPlanId);
    if (!plan) {
      setErrorMsg('Please select a membership plan.');
      return;
    }
    if (!startDate || !expiryDate) {
      setErrorMsg('Please ensure valid renewal dates.');
      return;
    }

    setIsSubmitting(true);
    triggerSoftHaptic();
    try {
      const { payment } = await renewMember({
        memberId: member.id,
        planId: plan.id,
        planName: plan.name,
        startDate,
        expiryDate,
        membershipFee: numFee,
        discount: numDiscount,
        amountPaid: numPaid,
        dueAmount,
        paymentMode,
        notes: notes.trim()
      });

      showToast({
        type: 'success',
        title: 'Membership Renewed Successfully',
        message: `${member.member_name}'s pass renewed till ${formatDisplayDate(expiryDate)}.`
      });

      setCompletedPayment(payment);
      if (onSuccess) onSuccess(payment);
    } catch (err: any) {
      const friendly = getUserFriendlyErrorMessage(err, 'Unable to renew membership. Please try again.');
      setErrorMsg(friendly);
      showToast({ type: 'error', message: friendly });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Renew Membership"
        className="bg-white rounded-3xl w-full max-w-md shadow-2xl flex flex-col max-h-[90vh] overflow-hidden border border-slate-200"
      >
        {/* Header */}
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center space-x-2.5">
            <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-400">
              <RefreshCw className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-sm sm:text-base">Renew Membership</h3>
              <p className="text-[11px] text-slate-400">
                {member.member_name} • {(member.batch).toUpperCase()}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-xl hover:bg-slate-800 text-slate-400 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Error message */}
        {errorMsg && (
          <div className="mx-4 mt-3 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center space-x-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleRenewSubmit} className="p-5 overflow-y-auto space-y-4">
          <div>
            <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
              Select Renewal Plan *
            </label>
            <select
              value={selectedPlanId}
              onChange={(e) => setSelectedPlanId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-slate-900 text-xs font-bold focus:bg-white focus:outline-none"
            >
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} — ₹{p.price} ({p.duration_months} mo)
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <DateInput
              label="Effective From"
              required
              value={startDate}
              onChange={(iso) => setStartDate(iso)}
            />

            <DateInput
              label="Extended Till"
              required
              value={expiryDate}
              onChange={(iso) => setExpiryDate(iso)}
            />
          </div>

          {/* Pricing summary */}
          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
            <div className="flex justify-between text-slate-600">
              <span>Plan Renewal Fee</span>
              <span>₹{numFee.toLocaleString('en-IN')}</span>
            </div>
            {numDiscount > 0 && (
              <div className="flex justify-between text-emerald-600 font-semibold">
                <span>Discount</span>
                <span>-₹{numDiscount.toLocaleString('en-IN')}</span>
              </div>
            )}
            <div className="flex justify-between font-bold text-slate-900 pt-1 border-t border-slate-200">
              <span>Net Payable</span>
              <span>₹{netPayable.toLocaleString('en-IN')}</span>
            </div>
            <div className="flex justify-between font-bold text-rose-600">
              <span>Balance Due</span>
              <span>₹{dueAmount.toLocaleString('en-IN')}</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                Discount (₹)
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={discount}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === '' || /^\d*(\.\d{0,2})?$/.test(val)) {
                    setDiscount(val);
                  }
                }}
                placeholder="0"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                Amount Paid (₹) *
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={amountPaid}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === '' || /^\d*(\.\d{0,2})?$/.test(val)) {
                    setIsManualPayment(true);
                    setAmountPaid(val);
                  }
                }}
                placeholder="0"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
              Payment Mode *
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPaymentMode('cash')}
                className={`py-2 px-2 rounded-xl text-center text-xs font-bold uppercase transition-all cursor-pointer ${
                  paymentMode === 'cash'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                Cash
              </button>
              <button
                type="button"
                onClick={() => setPaymentMode('online')}
                className={`py-2 px-2 rounded-xl text-center text-xs font-bold uppercase transition-all cursor-pointer ${
                  paymentMode === 'online'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                Online
              </button>
            </div>
          </div>

          <div className="pt-2 flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-3 px-4 rounded-xl border border-slate-300 text-slate-700 font-bold text-xs hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-extrabold text-xs flex items-center justify-center space-x-1.5 shadow-lg shadow-emerald-600/30 cursor-pointer"
            >
              {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <span>Confirm Renewal</span>}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
