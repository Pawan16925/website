import React, { useState } from 'react';
import { useGym } from '../../context/GymContext';
import { useToast } from '../../context/ToastContext';
import { getUserFriendlyErrorMessage } from '../../utils/errorHandler';
import { X, Layers, AlertCircle, Loader2 } from 'lucide-react';
import { useAccessibleModal } from '../../hooks/useAccessibleModal';

interface AddMembershipPlanModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export const AddMembershipPlanModal: React.FC<AddMembershipPlanModalProps> = ({
  isOpen,
  onClose,
  onSuccess
}) => {
  const { plans, addMembershipPlan } = useGym();
  const { showToast } = useToast();

  const [name, setName] = useState('');
  const [months, setMonths] = useState<string>('1');
  const [price, setPrice] = useState<string>('1500');
  const [admissionFee, setAdmissionFee] = useState<string>('200');
  const [description, setDescription] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const numMonths = parseInt(months, 10) || 1;
  const numPrice = parseFloat(price) || 0;
  const numAdmission = parseFloat(admissionFee) || 0;

  useAccessibleModal(isOpen && !isSubmitting, onClose);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!name.trim()) {
      setErrorMsg('Please enter a plan name.');
      return;
    }

    // Check duplicate
    const exists = plans.some(
      (p) => p.name.trim().toLowerCase() === name.trim().toLowerCase()
    );
    if (exists) {
      setErrorMsg(`A plan named "${name.trim()}" already exists.`);
      return;
    }

    if (numMonths <= 0) {
      setErrorMsg('Duration must be at least 1 month.');
      return;
    }
    if (numPrice < 0) {
      setErrorMsg('Fee cannot be negative.');
      return;
    }

    setIsSubmitting(true);
    try {
      await addMembershipPlan({
        name: name.trim(),
        duration_months: numMonths,
        duration_days: Math.max(1, numMonths) * 30,
        price: numPrice,
        admission_fee: Math.max(0, numAdmission),
        description: description.trim(),
        status: 'active'
      });

      setName('');
      setMonths('1');
      setPrice('1500');
      setAdmissionFee('200');
      setDescription('');
      showToast({
        type: 'success',
        title: 'Plan Created',
        message: `${name.trim()} plan added successfully.`
      });
      if (onSuccess) onSuccess();
      onClose();
    } catch (err: any) {
      const friendly = getUserFriendlyErrorMessage(err, 'Unable to create membership plan. Please try again.');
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
        aria-label="Add Membership Plan"
        className="bg-white rounded-3xl w-full max-w-md shadow-2xl flex flex-col overflow-hidden border border-slate-200"
      >
        {/* Header */}
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center space-x-2.5">
            <div className="p-2 rounded-xl bg-amber-500/20 text-amber-400">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-sm sm:text-base">Add Membership Plan</h3>
              <p className="text-[11px] text-slate-400">Create a new gym pricing tier</p>
            </div>
          </div>
          <button
            onClick={onClose}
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

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-3.5">
          {/* Preset Pill Buttons */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1.5">
              Quick Presets
            </label>
            <div className="flex flex-wrap gap-1.5">
              {[
                { name: '1 Month', months: 1, price: 1500 },
                { name: '3 Months', months: 3, price: 4000 },
                { name: '6 Months', months: 6, price: 7500 },
                { name: '12 Months', months: 12, price: 14000 }
              ].map((preset) => (
                <button
                  key={preset.name}
                  type="button"
                  onClick={() => {
                    setName(preset.name);
                    setMonths(String(preset.months));
                    setPrice(String(preset.price));
                  }}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px] transition-colors cursor-pointer"
                >
                  {preset.name}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
              Plan Name *
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. 3 Months Regular"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-xs font-semibold focus:ring-2 focus:ring-brand-500 focus:outline-none"
              autoFocus
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                Duration (Months) *
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={months}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === '' || /^\d+$/.test(val)) {
                    setMonths(val);
                  }
                }}
                placeholder="1"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-xs font-semibold focus:ring-2 focus:ring-brand-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                Plan Fee (₹) *
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={price}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === '' || /^\d*(\.\d{0,2})?$/.test(val)) {
                    setPrice(val);
                  }
                }}
                placeholder="0"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-xs font-semibold focus:ring-2 focus:ring-brand-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
              Admission / Registration Fee (₹)
            </label>
            <input
              type="text"
              inputMode="numeric"
              value={admissionFee}
              onChange={(e) => {
                const val = e.target.value;
                if (val === '' || /^\d*(\.\d{0,2})?$/.test(val)) {
                  setAdmissionFee(val);
                }
              }}
              placeholder="0"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-xs font-semibold focus:ring-2 focus:ring-brand-500 focus:outline-none"
            />
            <p className="text-[10px] text-slate-400 mt-0.5">
              One-time joining fee charged during new admission.
            </p>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
              Description (Optional)
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              placeholder="Includes cardio, weights, steam & locker"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-slate-900 text-xs focus:bg-white focus:ring-2 focus:ring-brand-500 focus:outline-none resize-none"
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
              type="submit"
              disabled={isSubmitting}
              className="flex-1 py-3 px-4 rounded-xl bg-brand-600 hover:bg-brand-500 disabled:opacity-60 text-white font-extrabold text-xs flex items-center justify-center space-x-1.5 shadow-lg shadow-brand-600/30 cursor-pointer"
            >
              {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <span>Create Plan</span>}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
