import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import {
  User,
  Mail,
  Phone,
  Lock,
  Eye,
  EyeOff,
  Dumbbell,
  MapPin,
  ChevronLeft,
  Loader2,
  AlertCircle
} from 'lucide-react';

export const SignUpScreen: React.FC = () => {
  const { signUp, errorMessage, clearError, setAuthScreen, isLoading } = useAuth();

  // Step 1: Account, Step 2: Gym Setup
  const [step, setStep] = useState<1 | 2>(1);

  // Step 1 State
  const [ownerName, setOwnerName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Step 2 State
  const [gymName, setGymName] = useState('');
  const [address, setAddress] = useState('');

  // Validation Errors
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [localGlobalError, setLocalGlobalError] = useState<string | null>(null);

  // Step 1 Validation & Proceed
  const handleStep1Continue = (e: React.FormEvent) => {
    e.preventDefault();
    clearError();
    setLocalGlobalError(null);
    const newErrors: Record<string, string> = {};

    const cleanName = ownerName.trim();
    const cleanEmail = email.trim();
    const cleanPhone = phone.trim();

    if (!cleanName) {
      newErrors.ownerName = 'Full Name is required.';
    }

    if (!cleanEmail) {
      newErrors.email = 'Email is required.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      newErrors.email = 'Please enter a valid email address.';
    }

    if (!cleanPhone) {
      newErrors.phone = 'Phone number is required.';
    } else if (cleanPhone.replace(/\D/g, '').length < 10) {
      newErrors.phone = 'Please enter a valid 10-digit phone number.';
    }

    if (!password) {
      newErrors.password = 'Password is required.';
    } else if (password.length < 6) {
      newErrors.password = 'Password must be at least 6 characters.';
    }

    if (!confirmPassword) {
      newErrors.confirmPassword = 'Confirm password is required.';
    } else if (confirmPassword !== password) {
      newErrors.confirmPassword = 'Confirm password must match password.';
    }

    setErrors(newErrors);

    if (Object.keys(newErrors).length === 0) {
      setStep(2);
    }
  };

  // Step 2 Final Submit & Gym Creation
  const handleFinalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearError();
    setLocalGlobalError(null);
    const newErrors: Record<string, string> = {};

    const cleanGymName = gymName.trim();
    if (!cleanGymName) {
      newErrors.gymName = 'Gym Name is required.';
    }

    setErrors(newErrors);
    if (Object.keys(newErrors).length > 0) return;

    await signUp({
      ownerName: ownerName.trim(),
      gymName: cleanGymName,
      email: email.trim().toLowerCase(),
      phone: phone.trim(),
      address: address.trim(),
      password,
      confirmPassword
    });
  };

  const activeError = localGlobalError || errorMessage;

  return (
    <div className="w-full bg-white rounded-3xl shadow-soft-sm border border-slate-200/90 p-6 sm:p-8 space-y-6">
      {/* Brand & Step Header */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <img
              src="/logo.png"
              alt="GymStax"
              width={32}
              height={32}
              className="w-8 h-8 rounded-xl object-cover shadow-sm ring-1 ring-slate-100"
            />
            <span className="font-black text-sm tracking-tight text-slate-900">GymStax</span>
          </div>

          <span className="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
            Step {step} of 2
          </span>
        </div>

        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            {step === 1 ? 'Create Account' : 'Gym Setup'}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {step === 1
              ? 'Enter your profile details to create your gym account.'
              : 'Enter your gym facility name and address to get started.'}
          </p>
        </div>
      </div>

      {/* Global Error Banner */}
      {activeError && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center space-x-2.5 animate-in fade-in duration-200">
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
          <span className="font-semibold leading-relaxed">{activeError}</span>
        </div>
      )}

      {/* STEP 1: CREATE ACCOUNT */}
      {step === 1 && (
        <form onSubmit={handleStep1Continue} className="space-y-3.5">
          {/* Full Name */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Full Name *
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none" />
              <input
                type="text"
                value={ownerName}
                onChange={(e) => {
                  setOwnerName(e.target.value);
                  if (errors.ownerName) setErrors((prev) => ({ ...prev, ownerName: '' }));
                }}
                placeholder="John Doe"
                className={`w-full pl-10 pr-3.5 py-2.5 bg-slate-50 hover:bg-slate-100/60 focus:bg-white rounded-xl border text-xs font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500 transition-all ${
                  errors.ownerName ? 'border-rose-300 ring-1 ring-rose-200' : 'border-slate-200'
                }`}
                autoFocus
              />
            </div>
            {errors.ownerName && (
              <p className="text-[11px] font-semibold text-rose-600 mt-1">{errors.ownerName}</p>
            )}
          </div>

          {/* Email */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Email *
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none" />
              <input
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (errors.email) setErrors((prev) => ({ ...prev, email: '' }));
                }}
                placeholder="gymowner@example.com"
                className={`w-full pl-10 pr-3.5 py-2.5 bg-slate-50 hover:bg-slate-100/60 focus:bg-white rounded-xl border text-xs font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500 transition-all ${
                  errors.email ? 'border-rose-300 ring-1 ring-rose-200' : 'border-slate-200'
                }`}
              />
            </div>
            {errors.email && (
              <p className="text-[11px] font-semibold text-rose-600 mt-1">{errors.email}</p>
            )}
          </div>

          {/* Phone Number */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Phone Number *
            </label>
            <div className="relative">
              <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none" />
              <input
                type="tel"
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  if (errors.phone) setErrors((prev) => ({ ...prev, phone: '' }));
                }}
                placeholder="9876543210"
                className={`w-full pl-10 pr-3.5 py-2.5 bg-slate-50 hover:bg-slate-100/60 focus:bg-white rounded-xl border text-xs font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500 transition-all ${
                  errors.phone ? 'border-rose-300 ring-1 ring-rose-200' : 'border-slate-200'
                }`}
              />
            </div>
            {errors.phone && (
              <p className="text-[11px] font-semibold text-rose-600 mt-1">{errors.phone}</p>
            )}
          </div>

          {/* Password */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Password *
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none" />
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (errors.password) setErrors((prev) => ({ ...prev, password: '' }));
                }}
                placeholder="At least 6 characters"
                className={`w-full pl-10 pr-10 py-2.5 bg-slate-50 hover:bg-slate-100/60 focus:bg-white rounded-xl border text-xs font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500 transition-all ${
                  errors.password ? 'border-rose-300 ring-1 ring-rose-200' : 'border-slate-200'
                }`}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3.5 top-3 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {errors.password && (
              <p className="text-[11px] font-semibold text-rose-600 mt-1">{errors.password}</p>
            )}
          </div>

          {/* Confirm Password */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Confirm Password *
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none" />
              <input
                type={showConfirmPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  if (errors.confirmPassword) setErrors((prev) => ({ ...prev, confirmPassword: '' }));
                }}
                placeholder="Re-enter password"
                className={`w-full pl-10 pr-10 py-2.5 bg-slate-50 hover:bg-slate-100/60 focus:bg-white rounded-xl border text-xs font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500 transition-all ${
                  errors.confirmPassword ? 'border-rose-300 ring-1 ring-rose-200' : 'border-slate-200'
                }`}
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                className="absolute right-3.5 top-3 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {errors.confirmPassword && (
              <p className="text-[11px] font-semibold text-rose-600 mt-1">{errors.confirmPassword}</p>
            )}
          </div>

          <button
            type="submit"
            className="w-full py-3 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-xs flex items-center justify-center space-x-2 shadow-sm active:scale-95 transition-all cursor-pointer mt-2"
          >
            <span>Continue</span>
          </button>
        </form>
      )}

      {/* STEP 2: GYM SETUP */}
      {step === 2 && (
        <form onSubmit={handleFinalSubmit} className="space-y-4">
          {/* Gym Name */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Gym Name *
            </label>
            <div className="relative">
              <Dumbbell className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none" />
              <input
                type="text"
                value={gymName}
                onChange={(e) => {
                  setGymName(e.target.value);
                  if (errors.gymName) setErrors((prev) => ({ ...prev, gymName: '' }));
                }}
                placeholder="e.g. Iron Fitness Gym"
                className={`w-full pl-10 pr-3.5 py-2.5 bg-slate-50 hover:bg-slate-100/60 focus:bg-white rounded-xl border text-xs font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500 transition-all ${
                  errors.gymName ? 'border-rose-300 ring-1 ring-rose-200' : 'border-slate-200'
                }`}
                autoFocus
              />
            </div>
            {errors.gymName && (
              <p className="text-[11px] font-semibold text-rose-600 mt-1">{errors.gymName}</p>
            )}
          </div>

          {/* Gym Address */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Gym Address <span className="text-slate-400 font-normal">(Optional)</span>
            </label>
            <div className="relative">
              <MapPin className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none" />
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="e.g. 2nd Floor, Main Market, Civil Lines"
                className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 hover:bg-slate-100/60 focus:bg-white rounded-xl border border-slate-200 text-xs font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500 transition-all"
              />
            </div>
          </div>

          {/* Buttons: Back & Continue / Create Gym */}
          <div className="space-y-2 pt-2">
            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-extrabold text-xs flex items-center justify-center space-x-2 shadow-sm active:scale-95 transition-all cursor-pointer"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Creating Gym...</span>
                </>
              ) : (
                <span>Continue / Create Gym</span>
              )}
            </button>

            <button
              type="button"
              disabled={isLoading}
              onClick={() => {
                setErrors({});
                setStep(1);
              }}
              className="w-full py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center justify-center space-x-1.5 transition-all cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Back to Account Details</span>
            </button>
          </div>
        </form>
      )}

      {/* Already Have Account Link */}
      <div className="pt-2 text-center border-t border-slate-100">
        <p className="text-xs text-slate-500">
          Already have an account?{' '}
          <button
            type="button"
            onClick={() => {
              clearError();
              setAuthScreen('login');
            }}
            className="font-bold text-brand-600 hover:text-brand-700 cursor-pointer"
          >
            Log In
          </button>
        </p>
      </div>
    </div>
  );
};

export default SignUpScreen;
