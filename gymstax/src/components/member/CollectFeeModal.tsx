import React, { useState, useEffect } from 'react';
import { Member, Payment, PaymentMode } from '../../types';
import { useGym } from '../../context/GymContext';
import { useToast } from '../../context/ToastContext';
import { triggerSoftHaptic } from '../../utils/haptics';
import { X, CreditCard, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import { ReceiptModal } from '../receipt/ReceiptModal';
import { getUserFriendlyErrorMessage } from '../../utils/errorHandler';
import { useAccessibleModal } from '../../hooks/useAccessibleModal';

interface CollectFeeModalProps {
  member: Member | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (payment: Payment) => void;
}

export const CollectFeeModal: React.FC<CollectFeeModalProps> = ({
  member,
  isOpen,
  onClose,
  onSuccess
}) => {
  const { collectDuePayment } = useGym();
  const { showToast } = useToast();

  const [amount, setAmount] = useState<string>('0');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('cash');
  const [notes, setNotes] = useState<string>('Pending fee clearance');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [completedPayment, setCompletedPayment] = useState<Payment | null>(null);

  const dueAmount = Number(member?.total_due_amount || 0);
  const numAmount = parseFloat(amount) || 0;

  useAccessibleModal(isOpen && !!member && !completedPayment && !isSubmitting, onClose);

  useEffect(() => {
    if (member) {
      setAmount(String(dueAmount));
      setNotes(`Clearance of pending dues for ${member.member_name} (${member.batch.toUpperCase()} batch)`);
      setErrorMsg('');
      setCompletedPayment(null);
    }
  }, [member, isOpen, dueAmount]);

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

  const handleCollectSubmit = async () => {
    if (isSubmitting) return;
    setErrorMsg('');
    if (numAmount <= 0) {
      setErrorMsg('Please enter an amount greater than 0.');
      return;
    }
    if (numAmount > dueAmount) {
      setErrorMsg(`Amount cannot exceed pending due of ₹${dueAmount.toLocaleString('en-IN')}.`);
      return;
    }

    setIsSubmitting(true);
    triggerSoftHaptic();
    try {
      const payment = await collectDuePayment({
        memberId: member.id,
        amount: numAmount,
        paymentMode,
        notes: notes.trim()
      });

      showToast({
        type: 'success',
        title: 'Due Collected Successfully',
        message: `Received ₹${numAmount.toLocaleString('en-IN')} from ${member.member_name}.`
      });

      setCompletedPayment(payment);
      if (onSuccess) onSuccess(payment);
    } catch (err: any) {
      const friendly = getUserFriendlyErrorMessage(err, 'Unable to record payment. Please try again.');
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
        aria-label="Collect Due Amount"
        className="bg-white rounded-3xl w-full max-w-sm shadow-2xl flex flex-col overflow-hidden border border-slate-200"
      >
        {/* Header */}
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center space-x-2.5">
            <div className="p-2 rounded-xl bg-indigo-500/20 text-indigo-400">
              <CreditCard className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-sm sm:text-base">Collect Due Amount</h3>
              <p className="text-[11px] text-slate-400">{member.member_name} ({member.member_id})</p>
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

        <div className="p-5 space-y-4">
          {/* Outstanding Due Card */}
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-100 text-center">
            <span className="text-[11px] uppercase tracking-wider font-bold text-rose-700">
              Total Outstanding Balance
            </span>
            <p className="text-3xl font-black text-rose-600 mt-1">
              ₹{dueAmount.toLocaleString('en-IN')}
            </p>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
              Collection Amount (₹) *
            </label>
            <input
              type="text"
              inputMode="numeric"
              value={amount}
              onChange={(e) => {
                const val = e.target.value;
                if (val === '' || /^\d*(\.\d{0,2})?$/.test(val)) {
                  setAmount(val);
                }
              }}
              placeholder="0"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm font-black text-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              autoFocus
            />
            {numAmount < dueAmount && (
              <p className="text-[11px] text-amber-600 font-semibold mt-1">
                Remaining due will be ₹{(dueAmount - numAmount).toLocaleString('en-IN')}.
              </p>
            )}
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
              Payment Mode *
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPaymentMode('cash')}
                className={`py-2.5 px-2 rounded-xl text-center text-xs font-bold uppercase transition-all cursor-pointer ${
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
                className={`py-2.5 px-2 rounded-xl text-center text-xs font-bold uppercase transition-all cursor-pointer ${
                  paymentMode === 'online'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                Online
              </button>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
              Receipt Note
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-slate-800 text-xs focus:bg-white focus:outline-none"
            />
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
              type="button"
              onClick={handleCollectSubmit}
              disabled={isSubmitting || numAmount <= 0}
              className="flex-1 py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-extrabold text-xs flex items-center justify-center space-x-1.5 shadow-lg shadow-emerald-600/30 cursor-pointer"
            >
              {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <span>Collect ₹{numAmount}</span>}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
