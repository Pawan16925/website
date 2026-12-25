import React from 'react';
import { useAuth } from '../../context/AuthContext';
import { Dumbbell, ArrowRight, ShieldCheck, Users, CreditCard, Sparkles } from 'lucide-react';

export const WelcomeScreen: React.FC = () => {
  const { setAuthScreen, isCloudConnected, isOnline } = useAuth();

  return (
    <div className="min-h-full flex flex-col justify-between p-6 sm:p-8 bg-slate-900 text-white select-none">
      {/* Top Header / Status */}
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-2.5">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-brand-600 to-indigo-500 flex items-center justify-center font-black text-sm text-white shadow-md shadow-brand-500/30">
            <Dumbbell className="w-5 h-5 text-white" />
          </div>
          <span className="font-extrabold tracking-tight text-white text-base">GymStax</span>
        </div>
        <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
          {!isCloudConnected ? 'Setup Required' : isOnline ? 'Cloud Active' : 'Reconnecting'}
        </span>
      </div>

      {/* Hero Visual & Branding */}
      <div className="my-auto py-8 text-center space-y-5">
        {/* Animated App Badge */}
        <div className="relative mx-auto w-24 h-24 rounded-3xl bg-gradient-to-tr from-brand-600 via-indigo-600 to-violet-500 flex items-center justify-center shadow-2xl shadow-brand-500/30 ring-4 ring-white/10">
          <Dumbbell className="w-12 h-12 text-white stroke-[2.2]" />
          <div className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-md border-2 border-slate-900">
            <Sparkles className="w-3.5 h-3.5" />
          </div>
        </div>

        <div className="space-y-1.5 max-w-xs mx-auto">
          <h1 className="text-3xl font-black tracking-tight text-white">
            GymStax
          </h1>
          <p className="text-sm font-bold text-brand-300">
            Smart Gym Management SaaS
          </p>
          <p className="text-xs text-slate-400 font-medium leading-relaxed">
            Manage gym members, membership plans, collections, dues and receipts effortlessly.
          </p>
        </div>

        {/* Feature Highlights Pills */}
        <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-slate-800/80 border border-slate-700/60 text-[11px] font-semibold text-slate-300">
            <Users className="w-3.5 h-3.5 text-brand-400" />
            <span>Members</span>
          </span>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-slate-800/80 border border-slate-700/60 text-[11px] font-semibold text-slate-300">
            <CreditCard className="w-3.5 h-3.5 text-emerald-400" />
            <span>Fees & Receipts</span>
          </span>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-slate-800/80 border border-slate-700/60 text-[11px] font-semibold text-slate-300">
            <ShieldCheck className="w-3.5 h-3.5 text-indigo-400" />
            <span>Member Pass</span>
          </span>
        </div>
      </div>

      {/* Bottom Primary Actions */}
      <div className="space-y-3 pb-2 pt-4">
        <button
          onClick={() => setAuthScreen('login')}
          className="w-full py-3.5 px-6 rounded-2xl bg-brand-600 hover:bg-brand-500 active:scale-[0.99] text-white font-extrabold text-sm flex items-center justify-center space-x-2 shadow-lg shadow-brand-600/30 transition-all cursor-pointer"
        >
          <span>Log In</span>
          <ArrowRight className="w-4 h-4" />
        </button>

        <button
          onClick={() => setAuthScreen('signup')}
          className="w-full py-3.5 px-6 rounded-2xl bg-slate-800/90 hover:bg-slate-750 active:scale-[0.99] text-white font-bold text-sm border border-slate-700/80 transition-all cursor-pointer"
        >
          Create Account
        </button>
      </div>
    </div>
  );
};
