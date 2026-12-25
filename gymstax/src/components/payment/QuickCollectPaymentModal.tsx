import React, { useState } from 'react';
import { useGym } from '../../context/GymContext';
import { Member, Payment, PaymentMode } from '../../types';
import { useToast } from '../../context/ToastContext';
import { triggerSoftHaptic } from '../../utils/haptics';
import { X, CreditCard, Search, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import { ReceiptModal } from '../receipt/ReceiptModal';
import { getUserFriendlyErrorMessage } from '../../utils/errorHandler';
import { useAccessibleModal } from '../../hooks/useAccessibleModal';

interface QuickCollectPaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const QuickCollectPaymentModal: React.FC<QuickCollectPaymentModalProps> = ({
  isOpen,
  onClose
}) => {
  const { members, collectDuePayment } = useGym();
  const { showToast } = useToast();

  const [search, setSearch] = useState('');
  const [selectedMember, setSelectedMember] = useState<Member | null>(null);
  const [amount, setAmount] = useState<string>('0');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('cash');
  const [notes, setNotes] = useState<string>('Fee collection');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [completedPayment, setCompletedPayment] = useState<Payment | null>(null);

  const numAmount = parseFloat(amount) || 0;

  useAccessibleModal(isOpen && !completedPayment && !isSubmitting, onClose);

  if (!isOpen) return null;

  // Filter members: prioritize members with pending due
  const dueMembers = members.filter((m) => (m.total_due_amount || 0) > 0);
  const otherMembers = members.filter((m) => (m.total_due_amount || 0) <= 0);
  const candidateMembers = [...dueMembers, ...otherMembers].filter((m) => {
    const q = search.toLowerCase().trim();
    return !q || m.member_name.toLowerCase().includes(q) || m.phone.includes(q) || m.member_id.toLowerCase().includes(q);
  });

  const handleSelectMember = (m: Member) => {
    setSelectedMember(m);
    setAmount(String(Number(m.total_due_amount || 0) || 1000));
    setNotes(`Fee collection for ${m.member_name}`);
    setErrorMsg('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMember) return;
    if (numAmount <= 0) {
      setErrorMsg('Please enter an amount greater than 0.');
      return;
    }

    setIsSubmitting(true);
    triggerSoftHaptic();
    try {
      const payment = await collectDuePayment({
        memberId: selectedMember.id,
        amount: numAmount,
        paymentMode,
        notes: notes.trim()
      });

      showToast({
        type: 'success',
        title: 'Payment Recorded',
        message: `Collected ₹${numAmount} from ${selectedMember.member_name}.`
      });

      setCompletedPayment(payment);
    } catch (err: any) {
      const friendly = getUserFriendlyErrorMessage(err, 'Unable to record payment. Please try again.');
      setErrorMsg(friendly);
      showToast({ type: 'error', message: friendly });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (completedPayment) {
    return (
      <ReceiptModal
        payment={completedPayment}
        member={selectedMember}
        isOpen={true}
        onClose={() => {
          setCompletedPayment(null);
          onClose();
        }}
      />
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Collect Payment"
        className="bg-white rounded-3xl w-full max-w-md shadow-2xl flex flex-col max-h-[90vh] overflow-hidden border border-slate-200"
      >
        {/* Header */}
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center space-x-2.5">
            <div className="p-2 rounded-xl bg-indigo-500/20 text-indigo-400">
              <CreditCard className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-sm sm:text-base">Collect Payment</h3>
              <p className="text-[11px] text-slate-400">Select a member to record fee payment</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-slate-800 text-slate-400 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {errorMsg && (
          <div className="mx-4 mt-3 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center space-x-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Content */}
        {!selectedMember ? (
          <div className="p-4 flex-1 overflow-y-auto space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search member by name, phone or ID..."
                className="w-full pl-9 pr-3 py-2.5 bg-slate-50 rounded-xl border border-slate-200 text-xs font-medium focus:bg-white focus:outline-none"
                autoFocus
              />
            </div>

            <div className="space-y-1.5">
              {candidateMembers.length === 0 ? (
                <div className="text-center py-8 text-xs text-slate-400">
                  No members found.
                </div>
              ) : (
                candidateMembers.map((m) => (
                  <div
                    key={m.id}
                    onClick={() => handleSelectMember(m)}
                    className="p-3 bg-white hover:bg-indigo-50/50 rounded-2xl border border-slate-200 cursor-pointer flex justify-between items-center transition-colors"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-xs text-slate-900">{m.member_name}</span>
                        <span className="text-[10px] text-slate-400 font-bold">{m.member_id}</span>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        {m.phone} • {(m.batch).toUpperCase()}
                      </p>
                    </div>

                    <div className="text-right">
                      {(m.total_due_amount || 0) > 0 ? (
                        <span className="text-xs font-black text-rose-600 bg-rose-50 px-2 py-0.5 rounded-full border border-rose-100">
                          Due ₹{m.total_due_amount}
                        </span>
                      ) : (
                        <span className="text-[11px] font-bold text-emerald-600">
                          No Due
                        </span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-4">
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex justify-between items-center">
              <div>
                <p className="font-extrabold text-xs text-slate-900">{selectedMember.member_name}</p>
                <p className="text-[11px] text-slate-500">
                  {selectedMember.phone} • {(selectedMember.batch).toUpperCase()}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedMember(null)}
                className="text-xs font-bold text-brand-600 hover:text-brand-700"
              >
                Change
              </button>
            </div>

            {(selectedMember.total_due_amount || 0) > 0 && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-100 flex justify-between items-center text-xs">
                <span className="text-rose-700 font-bold">Pending Due Balance:</span>
                <span className="text-sm font-black text-rose-700">₹{selectedMember.total_due_amount}</span>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                Amount Collected (₹) *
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
                onClick={() => setSelectedMember(null)}
                className="flex-1 py-3 px-4 rounded-xl border border-slate-300 text-slate-700 font-bold text-xs hover:bg-slate-50 cursor-pointer"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={isSubmitting || numAmount <= 0}
                className="flex-1 py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-extrabold text-xs flex items-center justify-center space-x-1.5 shadow-lg shadow-emerald-600/30 cursor-pointer"
              >
                {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <span>Collect ₹{numAmount}</span>}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
