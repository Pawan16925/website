import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useGym } from '../../context/GymContext';
import { useToast } from '../../context/ToastContext';
import { getUserFriendlyErrorMessage } from '../../utils/errorHandler';
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  Layers,
  Loader2,
  LogOut,
  MapPin,
  Phone,
  Plus,
  QrCode,
  Sparkles,
  Trash2,
  User
} from 'lucide-react';

export const OnboardingSetupScreen: React.FC = () => {
  const { currentUser, currentGym, updateProfileAndGym, completeOnboarding, logOut } = useAuth();
  const { plans, addMembershipPlan, deleteMembershipPlan } = useGym();
  const { showToast } = useToast();

  const [step, setStep] = useState<1 | 2>(1);

  // Step 1: Gym Profile Setup
  const [ownerName, setOwnerName] = useState(currentUser?.owner_name || '');
  const [phone, setPhone] = useState(currentGym?.phone || currentUser?.phone || '');
  const [gymName, setGymName] = useState(currentGym?.gym_name || '');
  const [address, setAddress] = useState(currentGym?.address || '');
  const [upiId, setUpiId] = useState(currentGym?.upi_id || '');
  const [currencySymbol, setCurrencySymbol] = useState(currentGym?.currency_symbol || '₹');
  const [invoicePrefix, setInvoicePrefix] = useState(currentGym?.invoice_prefix || 'GYM');
  const [expiryAlertDays, setExpiryAlertDays] = useState(String(currentGym?.expiry_alert_days || 7));
  const [profileError, setProfileError] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  // Step 2: Membership Plan Configuration (User-Defined Only)
  const [planName, setPlanName] = useState('');
  const [durationMonths, setDurationMonths] = useState('1');
  const [price, setPrice] = useState('');
  const [admissionFee, setAdmissionFee] = useState('0');
  const [description, setDescription] = useState('');
  const [planError, setPlanError] = useState('');
  const [addingPlan, setAddingPlan] = useState(false);
  const [deletingPlanId, setDeletingPlanId] = useState<string | null>(null);
  const [finishing, setFinishing] = useState(false);

  const handleSaveProfileStep = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError('');

    if (!ownerName.trim()) {
      setProfileError('Owner name is required.');
      return;
    }
    if (!gymName.trim()) {
      setProfileError('Gym name is required.');
      return;
    }
    if (!phone.trim() || phone.replace(/\D/g, '').length < 10) {
      setProfileError('Please enter a valid 10-digit phone number.');
      return;
    }

    setSavingProfile(true);
    const ok = await updateProfileAndGym({
      ownerName: ownerName.trim(),
      phone: phone.trim(),
      gymName: gymName.trim(),
      address: address.trim(),
      upiId: upiId.trim(),
      currencySymbol: currencySymbol.trim() || '₹',
      invoicePrefix: invoicePrefix.trim().toUpperCase().replace(/[^A-Z0-9]/g, '') || 'GYM',
      expiryAlertDays: parseInt(expiryAlertDays, 10) || 7,
      onboardingCompleted: false
    });
    setSavingProfile(false);

    if (ok) {
      showToast({
        type: 'success',
        title: 'Gym Profile Saved',
        message: 'Now add the membership plans your gym offers.'
      });
      setStep(2);
    } else {
      setProfileError('Unable to save gym profile to Supabase. Please check your details and try again.');
    }
  };

  const handleAddConfiguredPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setPlanError('');

    const cleanName = planName.trim();
    const numMonths = parseInt(durationMonths, 10);
    const numPrice = parseFloat(price);
    const numAdmission = parseFloat(admissionFee || '0') || 0;

    if (!cleanName) {
      setPlanError('Please enter a membership plan name.');
      return;
    }
    if (plans.some((p) => p.name.trim().toLowerCase() === cleanName.toLowerCase())) {
      setPlanError(`"${cleanName}" is already configured for your gym.`);
      return;
    }
    if (!Number.isFinite(numMonths) || numMonths < 1 || numMonths > 60) {
      setPlanError('Duration must be between 1 and 60 months.');
      return;
    }
    if (!Number.isFinite(numPrice) || numPrice < 0) {
      setPlanError('Please enter a valid fee amount (0 or higher).');
      return;
    }

    setAddingPlan(true);
    try {
      await addMembershipPlan({
        name: cleanName,
        duration_months: numMonths,
        duration_days: numMonths * 30,
        price: numPrice,
        admission_fee: Math.max(0, numAdmission),
        description: description.trim(),
        status: 'active'
      });

      setPlanName('');
      setDurationMonths('1');
      setPrice('');
      setAdmissionFee('0');
      setDescription('');

      showToast({
        type: 'success',
        title: 'Membership Plan Saved',
        message: `${cleanName} stored securely in Supabase.`
      });
    } catch (err: any) {
      setPlanError(getUserFriendlyErrorMessage(err, 'Failed to save membership plan.'));
    } finally {
      setAddingPlan(false);
    }
  };

  const handleDeletePlan = async (planId: string) => {
    setDeletingPlanId(planId);
    try {
      await deleteMembershipPlan(planId);
      showToast({ type: 'info', message: 'Membership plan removed.' });
    } catch (err: any) {
      showToast({
        type: 'error',
        message: getUserFriendlyErrorMessage(err, 'Unable to remove plan.')
      });
    } finally {
      setDeletingPlanId(null);
    }
  };

  const handleFinishOnboarding = async () => {
    setFinishing(true);
    const ok = await completeOnboarding();
    setFinishing(false);

    if (ok) {
      showToast({
        type: 'success',
        title: 'Gym Setup Complete',
        message: 'Welcome to your GymStax dashboard!'
      });
    } else {
      showToast({
        type: 'error',
        message: 'Could not finalize onboarding in Supabase. Please retry.'
      });
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between p-4 sm:p-6 selection:bg-brand-500 selection:text-white">
      <div className="w-full max-w-2xl mx-auto space-y-5 my-auto py-4">
        {/* Header Bar */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img
              src="/logo.png"
              alt="GymStax"
              width={40}
              height={40}
              className="w-10 h-10 rounded-xl object-cover shadow-sm ring-1 ring-slate-200"
            />
            <div>
              <span className="font-black text-base text-slate-900 tracking-tight block">
                GymStax Setup
              </span>
              <span className="text-xs text-slate-500 font-medium">
                {step === 1
                  ? 'Step 1 of 2 — Complete Your Gym Profile'
                  : 'Step 2 of 2 — Configure Membership Plans'}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={logOut}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-rose-50 text-slate-600 hover:text-rose-600 border border-slate-200 text-xs font-bold transition cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>

        {/* Stepper Indicator */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setStep(1)}
            className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
              step === 1
                ? 'bg-slate-900 text-white border-slate-900 shadow-soft-sm'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <span className="text-[10px] font-extrabold uppercase tracking-wider opacity-75 block">
              Step 1
            </span>
            <span className="text-xs font-extrabold flex items-center gap-1.5 mt-0.5">
              <Dumbbell className="w-3.5 h-3.5" />
              Gym Profile
            </span>
          </button>

          <button
            type="button"
            onClick={() => setStep(2)}
            className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
              step === 2
                ? 'bg-slate-900 text-white border-slate-900 shadow-soft-sm'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <span className="text-[10px] font-extrabold uppercase tracking-wider opacity-75 block">
              Step 2
            </span>
            <span className="text-xs font-extrabold flex items-center gap-1.5 mt-0.5">
              <Layers className="w-3.5 h-3.5" />
              Membership Plans ({plans.length})
            </span>
          </button>
        </div>

        {/* STEP 1 CARD */}
        {step === 1 && (
          <form
            onSubmit={handleSaveProfileStep}
            className="bg-white rounded-3xl border border-slate-200/90 shadow-soft-sm p-5 sm:p-6 space-y-4"
          >
            <div>
              <h1 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight">
                Verify Your Gym Profile
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                These details appear on digital member passes, payment receipts, and WhatsApp reminders.
              </p>
            </div>

            {profileError && (
              <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                <span>{profileError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                  Gym Name *
                </label>
                <div className="relative">
                  <Dumbbell className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                  <input
                    type="text"
                    value={gymName}
                    onChange={(e) => setGymName(e.target.value)}
                    placeholder="e.g. Apex Fitness Studio"
                    required
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                  Owner Full Name *
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                  <input
                    type="text"
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    placeholder="Your full name"
                    required
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                  Business Phone *
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="10-digit mobile number"
                    required
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                  UPI ID <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <div className="relative">
                  <QrCode className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                  <input
                    type="text"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="gym@upi"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                Gym Address <span className="text-slate-400 font-normal">(Optional)</span>
              </label>
              <div className="relative">
                <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Floor, Building, Street, City"
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                  Currency
                </label>
                <select
                  value={currencySymbol}
                  onChange={(e) => setCurrencySymbol(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-xs font-bold text-slate-900"
                >
                  <option value="₹">INR (₹)</option>
                  <option value="$">USD ($)</option>
                  <option value="€">EUR (€)</option>
                  <option value="£">GBP (£)</option>
                  <option value="AED">AED</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                  Invoice Prefix
                </label>
                <input
                  type="text"
                  maxLength={8}
                  value={invoicePrefix}
                  onChange={(e) => setInvoicePrefix(e.target.value.toUpperCase())}
                  placeholder="GYM"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-xs font-bold text-slate-900 uppercase"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                  Expiry Alert (d)
                </label>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={expiryAlertDays}
                  onChange={(e) => setExpiryAlertDays(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-xs font-bold text-slate-900"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={savingProfile}
              className="w-full py-3.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-extrabold text-xs flex items-center justify-center gap-2 shadow-sm active:scale-95 transition cursor-pointer"
            >
              {savingProfile ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Saving Gym Profile...</span>
                </>
              ) : (
                <>
                  <span>Save Profile &amp; Next: Membership Plans</span>
                  <ChevronRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        )}

        {/* STEP 2 CARD */}
        {step === 2 && (
          <div className="bg-white rounded-3xl border border-slate-200/90 shadow-soft-sm p-5 sm:p-6 space-y-5">
            <div>
              <div className="flex items-center justify-between gap-2">
                <h1 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight">
                  Configure Membership Plans
                </h1>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-extrabold">
                  <Sparkles className="w-3 h-3" />
                  100% Real Data
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Create the exact pricing plans you offer at <strong>{gymName || currentGym?.gym_name}</strong>. No demo plans, fake members, or sample payments are ever generated automatically.
              </p>
            </div>

            {/* Add Plan Form */}
            <form
              onSubmit={handleAddConfiguredPlan}
              className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3"
            >
              {planError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span>{planError}</span>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                  Plan Name *
                </label>
                <input
                  type="text"
                  value={planName}
                  onChange={(e) => setPlanName(e.target.value)}
                  placeholder="Enter plan name (e.g. Monthly Access, Quarterly Strength)"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                    Duration (Months) *
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={durationMonths}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === '' || /^\d+$/.test(val)) setDurationMonths(val);
                    }}
                    placeholder="1"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                    Plan Fee ({currencySymbol}) *
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={price}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === '' || /^\d*(\.\d{0,2})?$/.test(val)) setPrice(val);
                    }}
                    placeholder="e.g. 1200"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                    Admission ({currencySymbol})
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={admissionFee}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === '' || /^\d*(\.\d{0,2})?$/.test(val)) setAdmissionFee(val);
                    }}
                    placeholder="0"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                  Description <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Optional perks or rules"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>

              <button
                type="submit"
                disabled={addingPlan}
                className="w-full py-2.5 px-4 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white font-extrabold text-xs flex items-center justify-center gap-1.5 shadow-sm transition cursor-pointer"
              >
                {addingPlan ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Saving Plan to Supabase...</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-4 h-4" />
                    <span>Add Plan</span>
                  </>
                )}
              </button>
            </form>

            {/* Configured Plans List / Empty State */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                  Your Configured Plans ({plans.length})
                </h2>
              </div>

              {plans.length === 0 ? (
                <div className="p-6 rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 text-center space-y-1">
                  <Layers className="w-6 h-6 text-slate-400 mx-auto" />
                  <p className="text-xs font-bold text-slate-700">No plans added yet</p>
                  <p className="text-[11px] text-slate-500">
                    Use the form above to add your gym&apos;s membership tiers, or continue with a blank slate and create them later.
                  </p>
                </div>
              ) : (
                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {plans.map((p) => (
                    <div
                      key={p.id}
                      className="p-3 rounded-2xl bg-white border border-slate-200 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="font-extrabold text-xs text-slate-900 truncate">{p.name}</p>
                        <p className="text-[11px] text-slate-500">
                          {p.duration_months} Month{p.duration_months > 1 ? 's' : ''} ({p.duration_days}d) ·{' '}
                          <strong className="text-emerald-700">
                            {currencySymbol}
                            {Number(p.price).toLocaleString('en-IN')}
                          </strong>
                          {Number(p.admission_fee || 0) > 0 && ` (+${currencySymbol}${p.admission_fee} admission)`}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDeletePlan(p.id)}
                        disabled={deletingPlanId === p.id}
                        className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer shrink-0"
                        aria-label={`Remove ${p.name}`}
                      >
                        {deletingPlanId === p.id ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Trash2 className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Footer Controls */}
            <div className="flex flex-col sm:flex-row gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setStep(1)}
                disabled={finishing}
                className="py-3 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Back</span>
              </button>

              <button
                type="button"
                onClick={() => void handleFinishOnboarding()}
                disabled={finishing}
                className={`flex-1 py-3 px-4 rounded-xl font-extrabold text-xs flex items-center justify-center gap-2 transition cursor-pointer ${
                  plans.length > 0
                    ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-md shadow-emerald-600/20'
                    : 'bg-slate-900 hover:bg-slate-800 text-white'
                }`}
              >
                {finishing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Opening Dashboard...</span>
                  </>
                ) : plans.length > 0 ? (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Finish Setup &amp; Open Dashboard</span>
                  </>
                ) : (
                  <span>Skip Plans for Now &amp; Open Dashboard</span>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default OnboardingSetupScreen;
