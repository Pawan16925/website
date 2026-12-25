import React, { useState, useEffect } from 'react';
import { useGym } from '../../context/GymContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { triggerSoftHaptic } from '../../utils/haptics';
import { Member, Payment, PaymentMode, Gender, Batch } from '../../types';
import {
  X,
  User,
  Phone,
  CheckCircle2,
  AlertTriangle,
  ChevronRight,
  ChevronLeft,
  Loader2,
  Calendar,
  Layers,
  CreditCard
} from 'lucide-react';
import { calculateExpiryDate, TODAY_ISO, getTodayDateString } from '../../utils/dateUtils';
import { DateInput } from '../common/DateInput';
import { ReceiptModal } from '../receipt/ReceiptModal';
import { sendAutomaticWhatsAppReceipt } from '../../utils/whatsapp';
import { getMemberPortalUrl } from '../../utils/portal';
import { getUserFriendlyErrorMessage } from '../../utils/errorHandler';
import { useAccessibleModal } from '../../hooks/useAccessibleModal';

interface AddMemberModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AddMemberModal: React.FC<AddMemberModalProps> = ({
  isOpen,
  onClose
}) => {
  const { plans, addMember, templates } = useGym();
  const { currentGym } = useAuth();
  const { showToast } = useToast();

  const [step, setStep] = useState<number>(1);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Step 1: Member Info
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [gender, setGender] = useState<Gender>('male');
  const [batch, setBatch] = useState<Batch>('morning');
  const [email, setEmail] = useState('');
  const [height, setHeight] = useState<string>('');
  const [weight, setWeight] = useState<string>('');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');

  // Step 2: Membership Plan
  const [selectedPlanId, setSelectedPlanId] = useState<string>(plans[0]?.id || '');
  const [startDate, setStartDate] = useState<string>(getTodayDateString());
  const [expiryDate, setExpiryDate] = useState<string>('');

  // Step 3: Payment
  const [membershipFee, setMembershipFee] = useState<string>(String(plans[0]?.price || 1500));
  const [admissionFee, setAdmissionFee] = useState<string>(String(plans[0]?.admission_fee || 200));
  const [discount, setDiscount] = useState<string>('0');
  const [amountPaid, setAmountPaid] = useState<string>('1700');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('cash');
  const [isManualPayment, setIsManualPayment] = useState<boolean>(false);

  // Numeric calculation helpers
  const numAdmission = parseFloat(admissionFee) || 0;
  const numMembership = parseFloat(membershipFee) || 0;
  const numDiscount = parseFloat(discount) || 0;
  const numPaid = parseFloat(amountPaid) || 0;
  const netPayable = Math.max(0, numAdmission + numMembership - numDiscount);
  const dueAmount = Math.max(0, netPayable - numPaid);

  // Completed result
  const [completedResult, setCompletedResult] = useState<{
    member: Member;
    payment: Payment;
  } | null>(null);

  useAccessibleModal(isOpen && !completedResult && !isSubmitting, onClose);

  // Reset form cleanly when modal opens
  useEffect(() => {
    if (isOpen) {
      setStep(1);
      setErrorMsg('');
      setIsSubmitting(false);
      setName('');
      setPhone('');
      setEmail('');
      setAddress('');
      setNotes('');
      setHeight('');
      setWeight('');
      setGender('male');
      setBatch('morning');
      setStartDate(getTodayDateString());
      setDiscount('0');
      setIsManualPayment(false);
      setCompletedResult(null);

      if (plans.length > 0) {
        setSelectedPlanId(plans[0].id);
        setMembershipFee(String(Number(plans[0].price) || 0));
        setAdmissionFee(String(Number(plans[0].admission_fee) || 0));
      }
    }
  }, [isOpen, plans]);

  // Sync fee defaults when selected plan changes
  useEffect(() => {
    const plan = plans.find((p) => p.id === selectedPlanId) || plans[0];
    if (plan) {
      const pPrice = Number(plan.price) || 0;
      const pAdm = Number(plan.admission_fee || 0);
      setMembershipFee(String(pPrice));
      setAdmissionFee(String(pAdm));
      if (!isManualPayment) {
        setAmountPaid(String(Math.max(0, pPrice + pAdm - numDiscount)));
      }
    }
  }, [selectedPlanId, plans, isManualPayment, numDiscount]);

  // Sync auto-calculated expiry date whenever startDate or plan changes
  useEffect(() => {
    const plan = plans.find((p) => p.id === selectedPlanId);
    const months = plan?.duration_months || 1;
    const days = plan?.duration_days;
    const calculated = calculateExpiryDate(startDate, months, days ? undefined : undefined);
    setExpiryDate(calculated);
  }, [selectedPlanId, startDate, plans]);

  // Auto-sync amountPaid to netPayable if not manually customized
  useEffect(() => {
    if (!isManualPayment) {
      setAmountPaid(String(netPayable));
    }
  }, [netPayable, isManualPayment]);

  if (!isOpen) return null;

  // Step 1 validation
  const handleNextFromStep1 = () => {
    setErrorMsg('');
    if (!name.trim()) {
      setErrorMsg('Please enter member name.');
      return;
    }
    if (!phone.trim() || phone.replace(/\D/g, '').length < 10) {
      setErrorMsg('Please enter a valid 10-digit mobile number.');
      return;
    }
    triggerSoftHaptic();
    setStep(2);
  };

  // Step 2 validation
  const handleNextFromStep2 = () => {
    setErrorMsg('');
    if (plans.length === 0) {
      setErrorMsg('Please create at least one membership plan first.');
      return;
    }
    if (!selectedPlanId) {
      setErrorMsg('Please select a membership plan.');
      return;
    }
    if (!startDate || !expiryDate) {
      setErrorMsg('Please ensure valid start and expiry dates.');
      return;
    }
    triggerSoftHaptic();
    setStep(3);
  };

  // Final Submit
  const handleFinalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (numPaid < 0) {
      setErrorMsg('Amount paid cannot be negative.');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await addMember({
        name: name.trim(),
        phone: phone.trim(),
        gender,
        batch,
        email: email.trim() || undefined,
        height: height ? parseFloat(height) : undefined,
        weight: weight ? parseFloat(weight) : undefined,
        address: address.trim() || undefined,
        planId: selectedPlanId,
        startDate,
        expiryDate,
        admissionFee: numAdmission,
        membershipFee: numMembership,
        discount: numDiscount,
        amountPaid: numPaid,
        paymentMode,
        notes: notes.trim() || undefined
      });

      showToast({
        type: 'success',
        title: 'Member Enrolled Successfully',
        message: `${name.trim()} enrolled in ${(batch).toUpperCase()} batch.`
      });

      // Automatically send the WhatsApp payment receipt using the dynamically populated template
      try {
        const receiptTemplate = templates.find((t) => t.template_key === 'receipt')?.template_content;
        sendAutomaticWhatsAppReceipt({
          member: result.member,
          payment: result.payment,
          gymName: currentGym?.gym_name || 'GymStax Fitness',
          template: receiptTemplate,
          portalUrl: getMemberPortalUrl(result.member.portal_token)
        });
      } catch (waErr) {
        console.warn('Error launching WhatsApp receipt automatically:', waErr);
      }

      setCompletedResult(result);
    } catch (err: any) {
      const friendly = getUserFriendlyErrorMessage(err, 'Unable to save member. Please try again.');
      setErrorMsg(friendly);
      showToast({ type: 'error', message: friendly });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Add New Gym Member"
          className="bg-white rounded-3xl w-full max-w-lg shadow-2xl flex flex-col max-h-[92vh] overflow-hidden border border-slate-200"
        >
          {/* Header */}
          <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
            <div className="flex items-center space-x-2.5">
              <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-400">
                <User className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-extrabold text-sm sm:text-base">Add New Gym Member</h3>
                <p className="text-[11px] text-slate-400">
                  Step {step} of 3 — {step === 1 ? 'Personal Info' : step === 2 ? 'Select Plan' : 'Collect Payment'}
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

          {/* Stepper Progress Bar */}
          <div className="w-full bg-slate-100 h-1 flex shrink-0">
            <div
              className={`h-full bg-emerald-500 transition-all duration-300 ${
                step === 1 ? 'w-1/3' : step === 2 ? 'w-2/3' : 'w-full'
              }`}
            />
          </div>

          {/* Error Message */}
          {errorMsg && (
            <div className="mx-5 mt-3 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center space-x-2 shrink-0">
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-500" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Modal Content */}
          <div className="flex-1 overflow-y-auto p-5">
            {/* STEP 1: PERSONAL DETAILS */}
            {step === 1 && (
              <div className="space-y-3.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Rahul Sharma"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-slate-900 text-xs font-semibold focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    autoFocus
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                      Phone Number *
                    </label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="9876543210"
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-slate-900 text-xs font-semibold focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                      Gender *
                    </label>
                    <select
                      value={gender}
                      onChange={(e) => setGender(e.target.value as Gender)}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-slate-900 text-xs font-semibold focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    >
                      <option value="male">Male</option>
                      <option value="female">Female</option>
                      <option value="other">Other</option>
                    </select>
                  </div>
                </div>

                {/* Batch Selector */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1.5">
                    Workout Batch *
                  </label>
                  <div className="grid grid-cols-4 gap-2">
                    {(['morning', 'noon', 'evening', 'night'] as Batch[]).map((b) => (
                      <button
                        key={b}
                        type="button"
                        onClick={() => setBatch(b)}
                        className={`py-2 px-1 rounded-xl text-center text-xs font-bold uppercase transition-all cursor-pointer ${
                          batch === b
                            ? 'bg-emerald-600 text-white shadow-sm ring-2 ring-emerald-400'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {b}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                      Height (cm)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      value={height}
                      onChange={(e) => setHeight(e.target.value)}
                      placeholder="175"
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-slate-900 text-xs focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                      Weight (kg)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      value={weight}
                      onChange={(e) => setWeight(e.target.value)}
                      placeholder="72"
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-slate-900 text-xs focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                    Email Address (Optional)
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="member@gmail.com"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-slate-900 text-xs focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                    Address (Optional)
                  </label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Flat / Street address"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-slate-900 text-xs focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
              </div>
            )}

            {/* STEP 2: MEMBERSHIP PLAN */}
            {step === 2 && (
              <div className="space-y-4">
                {plans.length === 0 ? (
                  <div className="text-center py-8 bg-amber-50 rounded-2xl border border-amber-200 p-4">
                    <p className="text-xs font-bold text-amber-800">No Membership Plans Created Yet</p>
                    <p className="text-[11px] text-amber-600 mt-1">
                      Please add at least one gym membership plan before enrolling members.
                    </p>
                  </div>
                ) : (
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase mb-2">
                      Select Membership Plan *
                    </label>
                    <div className="space-y-2">
                      {plans.map((p) => (
                        <div
                          key={p.id}
                          onClick={() => setSelectedPlanId(p.id)}
                          className={`p-3.5 rounded-2xl border cursor-pointer transition-all ${
                            selectedPlanId === p.id
                              ? 'bg-emerald-50 border-emerald-500 ring-2 ring-emerald-500/20 shadow-sm'
                              : 'bg-white border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex justify-between items-center">
                            <div>
                              <p className="font-extrabold text-xs text-slate-900">{p.name}</p>
                              <p className="text-[11px] text-slate-500">
                                {p.duration_months} Month{p.duration_months > 1 ? 's' : ''} ({p.duration_days} days)
                                {p.admission_fee > 0 && ` • ₹${p.admission_fee} Admission`}
                              </p>
                            </div>
                            <div className="text-right">
                              <span className="font-black text-sm text-emerald-700">
                                ₹{Number(p.price).toLocaleString('en-IN')}
                              </span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3 pt-2">
                  <DateInput
                    label="Joining Date"
                    required
                    value={startDate}
                    onChange={(iso) => setStartDate(iso)}
                  />

                  <DateInput
                    label="Expiry Date"
                    required
                    value={expiryDate}
                    onChange={(iso) => setExpiryDate(iso)}
                  />
                </div>
              </div>
            )}

            {/* STEP 3: PAYMENT & CONFIRMATION */}
            {step === 3 && (
              <form onSubmit={handleFinalSubmit} className="space-y-4">
                {/* Real-time Calculation Card */}
                <div className="p-4 rounded-2xl bg-gradient-to-br from-slate-900 to-indigo-950 text-white space-y-2">
                  <div className="flex justify-between text-xs text-slate-300">
                    <span>Admission Fee:</span>
                    <span>₹{numAdmission.toLocaleString('en-IN')}</span>
                  </div>
                  <div className="flex justify-between text-xs text-slate-300">
                    <span>Membership Fee:</span>
                    <span>₹{numMembership.toLocaleString('en-IN')}</span>
                  </div>
                  {numDiscount > 0 && (
                    <div className="flex justify-between text-xs text-emerald-400 font-semibold">
                      <span>Discount:</span>
                      <span>-₹{numDiscount.toLocaleString('en-IN')}</span>
                    </div>
                  )}
                  <div className="pt-2 border-t border-white/10 flex justify-between items-baseline">
                    <span className="text-xs uppercase font-bold text-slate-200">Amount Payable:</span>
                    <span className="text-xl font-black text-white">
                      ₹{netPayable.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="flex justify-between items-baseline pt-1">
                    <span className="text-xs font-bold text-amber-300">Balance Due:</span>
                    <span className="text-sm font-black text-amber-300">
                      ₹{dueAmount.toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                      Admission (₹)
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
                      className="w-full px-2.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                      Fee (₹)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={membershipFee}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === '' || /^\d*(\.\d{0,2})?$/.test(val)) {
                          setMembershipFee(val);
                        }
                      }}
                      placeholder="0"
                      className="w-full px-2.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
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
                      className="w-full px-2.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                </div>

                {/* Amount Paid & Mode */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                      Amount Collected (₹) *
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
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-xs font-black text-emerald-700 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                      Payment Mode *
                    </label>
                    <div className="grid grid-cols-2 gap-1.5 mt-0.5">
                      <button
                        type="button"
                        onClick={() => setPaymentMode('cash')}
                        className={`py-2 px-1 rounded-xl text-center text-xs font-bold uppercase transition-all cursor-pointer ${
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
                        className={`py-2 px-1 rounded-xl text-center text-xs font-bold uppercase transition-all cursor-pointer ${
                          paymentMode === 'online'
                            ? 'bg-emerald-600 text-white shadow-sm'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        Online
                      </button>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                    Notes (Optional)
                  </label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="e.g. Paid partial fee, balance next week"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-slate-900 text-xs focus:bg-white focus:outline-none"
                  />
                </div>
              </form>
            )}
          </div>

          {/* Footer Navigation Buttons */}
          <div className="p-4 bg-slate-50 border-t border-slate-200 flex justify-between items-center shrink-0">
            {step > 1 ? (
              <button
                type="button"
                onClick={() => {
                  triggerSoftHaptic();
                  setStep((s) => s - 1);
                }}
                className="py-2.5 px-4 rounded-xl border border-slate-300 text-slate-700 font-bold text-xs flex items-center space-x-1 hover:bg-slate-100 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Back</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="py-2.5 px-4 rounded-xl border border-slate-300 text-slate-700 font-bold text-xs hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
            )}

            {step === 1 && (
              <button
                type="button"
                onClick={handleNextFromStep1}
                className="py-2.5 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs flex items-center space-x-1.5 shadow-md shadow-emerald-600/30 cursor-pointer"
              >
                <span>Continue</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            )}

            {step === 2 && (
              <button
                type="button"
                onClick={handleNextFromStep2}
                disabled={plans.length === 0}
                className="py-2.5 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-extrabold text-xs flex items-center space-x-1.5 shadow-md shadow-emerald-600/30 cursor-pointer"
              >
                <span>Payment</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            )}

            {step === 3 && (
              <button
                type="button"
                onClick={handleFinalSubmit}
                disabled={isSubmitting}
                className="py-2.5 px-6 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-extrabold text-xs flex items-center space-x-2 shadow-lg shadow-emerald-600/30 cursor-pointer"
              >
                {isSubmitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Confirm & Enroll</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>

      {completedResult && (
        <ReceiptModal
          payment={completedResult.payment}
          member={completedResult.member}
          isOpen={!!completedResult}
          onClose={() => {
            setCompletedResult(null);
            onClose();
          }}
        />
      )}
    </>
  );
};
