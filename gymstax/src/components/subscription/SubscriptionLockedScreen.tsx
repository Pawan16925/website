import React, { useState } from 'react';
import { Gym, GymStaxSubscription } from '../../types';
import {
  ADMIN_CONTACT_PHONE,
  getAdminWhatsAppUrl,
  getEffectiveSubscriptionStatus,
  formatSubscriptionDate
} from '../../utils/subscription';
import {
  ShieldAlert,
  MessageCircle,
  PhoneCall,
  RefreshCw,
  LogOut,
  CheckCircle2,
  Lock,
  Calendar,
  AlertTriangle
} from 'lucide-react';

interface SubscriptionLockedScreenProps {
  gym: Gym | null;
  subscription: GymStaxSubscription | null;
  ownerName?: string;
  onRefresh: () => Promise<void>;
  onSignOut: () => void;
}

export const SubscriptionLockedScreen: React.FC<SubscriptionLockedScreenProps> = ({
  gym,
  subscription,
  ownerName,
  onRefresh,
  onSignOut
}) => {
  const [isRefreshing, setIsRefreshing] = useState(false);

  const effectiveStatus = getEffectiveSubscriptionStatus(subscription);
  const isSuspended = effectiveStatus === 'suspended';

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setIsRefreshing(false);
    }
  };

  const whatsappUrl = getAdminWhatsAppUrl(gym?.gym_name, ownerName, gym?.phone);

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4 sm:p-6 text-slate-900 select-none animate-in fade-in duration-200">
      <div className="w-full max-w-md bg-white rounded-3xl border border-slate-200 shadow-xl overflow-hidden">
        {/* Header Ribbon */}
        <div className="bg-slate-900 text-white p-6 text-center relative">
          <div className="w-16 h-16 rounded-2xl bg-slate-800 border border-slate-700/80 flex items-center justify-center mx-auto mb-3 shadow-md">
            {isSuspended ? (
              <AlertTriangle className="w-8 h-8 text-amber-400" />
            ) : (
              <Lock className="w-8 h-8 text-rose-500" />
            )}
          </div>
          <h1 className="text-xl font-black tracking-tight text-white">
            {isSuspended ? 'Account Suspended' : 'GymStax Trial Expired'}
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            {gym?.gym_name || 'GymStax Fitness'}
          </p>
        </div>

        {/* Content Body */}
        <div className="p-6 space-y-5">
          {/* Main Notice */}
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200/80 text-center space-y-1.5">
            <p className="text-xs font-bold text-rose-900 leading-relaxed">
              {isSuspended
                ? 'Your GymStax platform access has been temporarily suspended by the administrator.'
                : 'Your 10-day free GymStax trial has ended.'}
            </p>
            <p className="text-[11px] text-rose-700">
              To continue using GymStax, please activate your GymStax subscription.
            </p>
          </div>

          {/* Preserved Data Assurance */}
          <div className="flex items-start space-x-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-100 text-xs text-slate-600">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="font-bold text-slate-800">Your data is completely safe</p>
              <p className="text-[11px] text-slate-500 leading-snug">
                All your gym members, plans, payment records, and receipts remain safely preserved in the database.
              </p>
            </div>
          </div>

          {/* Subscription Dates Recap */}
          {subscription && (
            <div className="text-[11px] text-slate-500 bg-slate-50 rounded-xl p-3 border border-slate-100 space-y-1.5">
              <div className="flex justify-between">
                <span>Trial Period:</span>
                <span className="font-semibold text-slate-700">
                  {formatSubscriptionDate(subscription.trial_started_at)} – {formatSubscriptionDate(subscription.trial_ends_at)}
                </span>
              </div>
              {subscription.subscription_ends_at && (
                <div className="flex justify-between">
                  <span>Last Active Expiry:</span>
                  <span className="font-semibold text-slate-700">
                    {formatSubscriptionDate(subscription.subscription_ends_at)}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Admin Contact Card */}
          <div className="border border-slate-200 rounded-2xl p-4 bg-white text-center space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Contact GymStax Admin
            </p>
            <p className="text-lg font-black text-slate-900 tracking-tight flex items-center justify-center gap-1.5">
              <PhoneCall className="w-4 h-4 text-brand-600" />
              <span>{ADMIN_CONTACT_PHONE}</span>
            </p>
            <p className="text-[11px] text-slate-500">
              Reach out via WhatsApp or call to activate your subscription instantly.
            </p>
          </div>

          {/* Action Buttons */}
          <div className="space-y-2.5 pt-1">
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/20 active:scale-[0.99] transition-all cursor-pointer"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Contact Admin on WhatsApp</span>
            </a>

            <div className="flex items-center gap-2">
              <button
                onClick={handleRefresh}
                disabled={isRefreshing}
                className="flex-1 py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
                <span>{isRefreshing ? 'Checking...' : 'Check Status'}</span>
              </button>

              <button
                onClick={onSignOut}
                className="py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-rose-50 hover:text-rose-600 text-slate-600 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
