import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import {
  Mail,
  ChevronLeft,
  CheckCircle2,
  AlertCircle,
  Loader2
} from 'lucide-react';

export const ForgotPasswordScreen: React.FC = () => {
  const { forgotPassword, clearError, setAuthScreen } = useAuth();

  const [email, setEmail] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearError();
    setStatusMessage(null);

    const cleanEmail = email.trim();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setStatusMessage('Please enter a valid email address.');
      setIsSuccess(false);
      return;
    }

    setIsSubmitting(true);
    const res = await forgotPassword(cleanEmail.toLowerCase());
    setIsSubmitting(false);
    setStatusMessage(res.message);
    setIsSuccess(res.success);
  };

  return (
    <div className="w-full bg-white rounded-3xl shadow-soft-sm border border-slate-200/90 p-6 sm:p-8 space-y-6">
      {/* Brand Header */}
      <div className="text-center space-y-2">
        <img
          src="/logo.png"
          alt="GymStax"
          className="w-14 h-14 rounded-2xl mx-auto object-cover shadow-md ring-1 ring-slate-100"
        />
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            Reset Password
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Enter your email to receive recovery instructions.
          </p>
        </div>
      </div>

      {statusMessage && (
        <div
          className={`p-3.5 rounded-2xl text-xs flex items-center space-x-2.5 animate-in fade-in duration-200 ${
            isSuccess
              ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border border-rose-200 text-rose-700'
          }`}
        >
          {isSuccess ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
          )}
          <span className="font-semibold leading-relaxed">{statusMessage}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1.5">
            Registered Email Address
          </label>
          <div className="relative">
            <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5 pointer-events-none" />
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="gymowner@example.com"
              className="w-full pl-10 pr-4 py-3 bg-slate-50 hover:bg-slate-100/60 focus:bg-white rounded-xl border border-slate-200 text-xs font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500 transition-all"
              autoFocus
              autoComplete="email"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full py-3.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-extrabold text-xs flex items-center justify-center space-x-2 shadow-sm active:scale-95 transition-all cursor-pointer mt-2"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Sending Instructions...</span>
            </>
          ) : (
            <span>Send Reset Link</span>
          )}
        </button>
      </form>

      <div className="pt-2 text-center border-t border-slate-100">
        <button
          type="button"
          onClick={() => {
            clearError();
            setAuthScreen('login');
          }}
          className="inline-flex items-center space-x-1.5 text-xs font-bold text-brand-600 hover:text-brand-700 cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>Back to Log In</span>
        </button>
      </div>
    </div>
  );
};

export default ForgotPasswordScreen;
