import React, { useState } from 'react';
import { useAdminAuth } from '../../context/AdminAuthContext';
import { getUserFriendlyErrorMessage } from '../../utils/errorHandler';
import { ShieldCheck, Lock, Mail, AlertCircle, Loader2, ArrowRight } from 'lucide-react';

export const AdminLoginView: React.FC<{ onLoginSuccess: () => void }> = ({ onLoginSuccess }) => {
  const { adminLogin, adminError, clearAdminError, isLoggingIn } = useAdminAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    clearAdminError();
    setLocalError(null);

    if (!email.trim()) {
      setLocalError('Please enter administrator email address.');
      return;
    }
    if (!password) {
      setLocalError('Please enter administrator password.');
      return;
    }

    try {
      const success = await adminLogin(email, password);
      if (success) {
        onLoginSuccess();
      }
    } catch (err: any) {
      setLocalError(getUserFriendlyErrorMessage(err, 'An unexpected error occurred during admin sign-in.'));
    }
  };

  const displayedError = localError || adminError;

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 flex items-center justify-center p-4 selection:bg-brand-500 selection:text-white">
      <div className="w-full max-w-md bg-slate-800/90 border border-slate-700/80 rounded-2xl p-6 sm:p-8 shadow-2xl backdrop-blur">
        {/* Header */}
        <div className="flex flex-col items-center text-center mb-8">
          <div className="relative mb-4">
            <img
              src="/logo.png"
              alt="GymStax"
              className="w-16 h-16 rounded-2xl object-cover shadow-lg ring-2 ring-brand-500/30"
            />
            <div className="absolute -bottom-1 -right-1 bg-brand-500 text-white p-1 rounded-full shadow">
              <ShieldCheck className="w-4 h-4" />
            </div>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            GymStax Platform Admin
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Authorized administrator access & gym management
          </p>
        </div>

        {/* Error message */}
        {displayedError && (
          <div className="mb-6 p-4 bg-rose-500/10 border border-rose-500/30 rounded-xl text-sm space-y-2 animate-in fade-in">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-5 h-5 flex-shrink-0 text-rose-400 mt-0.5" />
              <div className="space-y-1">
                {displayedError.startsWith('Database Schema Error') && (
                  <div className="inline-block px-2 py-0.5 bg-rose-500/20 text-rose-300 text-[11px] font-bold rounded uppercase tracking-wider">
                    Supabase Schema Token Issue
                  </div>
                )}
                {displayedError.startsWith('Account Not Found') && (
                  <div className="inline-block px-2 py-0.5 bg-rose-500/20 text-rose-300 text-[11px] font-bold rounded uppercase tracking-wider">
                    User Does Not Exist
                  </div>
                )}
                {displayedError.startsWith('Incorrect Password') && (
                  <div className="inline-block px-2 py-0.5 bg-amber-500/20 text-amber-300 text-[11px] font-bold rounded uppercase tracking-wider">
                    Wrong Password
                  </div>
                )}
                {displayedError.startsWith('Email Not Confirmed') && (
                  <div className="inline-block px-2 py-0.5 bg-blue-500/20 text-blue-300 text-[11px] font-bold rounded uppercase tracking-wider">
                    Email Verification Required
                  </div>
                )}
                {displayedError.startsWith('Access Denied') && (
                  <div className="inline-block px-2 py-0.5 bg-purple-500/20 text-purple-300 text-[11px] font-bold rounded uppercase tracking-wider">
                    Role Privilege Error
                  </div>
                )}
                <p className="text-rose-200 text-xs sm:text-sm font-medium leading-relaxed">
                  {displayedError}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Login Form */}
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
              Admin Email
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                <Mail className="w-4 h-4" />
              </div>
              <input
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  clearAdminError();
                  setLocalError(null);
                }}
                placeholder="admin@gymstax.in"
                className="w-full pl-10 pr-4 py-2.5 bg-slate-900/80 border border-slate-700 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent text-sm"
                required
                autoComplete="email"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
              Password
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                <Lock className="w-4 h-4" />
              </div>
              <input
                type="password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  clearAdminError();
                  setLocalError(null);
                }}
                placeholder="••••••••••••"
                className="w-full pl-10 pr-4 py-2.5 bg-slate-900/80 border border-slate-700 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent text-sm"
                required
                autoComplete="current-password"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isLoggingIn}
            className="w-full mt-2 py-3 px-4 bg-brand-500 hover:bg-brand-600 active:scale-[0.99] text-white font-semibold rounded-xl transition duration-150 flex items-center justify-center gap-2 shadow-lg shadow-brand-500/20 disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {isLoggingIn ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>Verifying credentials...</span>
              </>
            ) : (
              <>
                <span>Sign In to Admin Portal</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        {/* Security badge footer */}
        <div className="mt-8 pt-6 border-t border-slate-700/60 text-center">
          <p className="text-xs text-slate-400">
            Strict role-based access control enabled. Only accounts with verified <code className="text-slate-300 bg-slate-900 px-1 py-0.5 rounded">platform_admin</code> privileges can access this area.
          </p>
        </div>
      </div>
    </div>
  );
};
