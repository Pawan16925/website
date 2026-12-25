import React from 'react';
import { AdminStats } from '../../../types';
import { AdminStatsSkeleton } from '../../../components/common/Skeleton';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  IndianRupee,
  Users,
  XCircle
} from 'lucide-react';

export type FilterStatus = 'all' | 'trial' | 'active' | 'expiring_soon' | 'expired' | 'suspended';

interface AdminStatsCardsProps {
  stats: AdminStats;
  loading: boolean;
  activeStatusFilter: FilterStatus;
  onSelectStatusFilter: (status: FilterStatus) => void;
}

export const AdminStatsCards: React.FC<AdminStatsCardsProps> = ({
  stats,
  loading,
  activeStatusFilter,
  onSelectStatusFilter
}) => {
  if (loading) {
    return <AdminStatsSkeleton />;
  }

  const totalGyms = stats.totalGyms || 0;
  const activeRate = totalGyms > 0 ? Math.round(((stats.activeGyms + stats.trialGyms) / totalGyms) * 100) : 0;

  const statusCards: Array<{
    key: FilterStatus;
    label: string;
    value: number;
    icon: React.ReactNode;
    accent: string;
    activeRing: string;
  }> = [
    {
      key: 'active',
      label: 'Active Paid',
      value: stats.activeGyms,
      icon: <CheckCircle2 className="w-4 h-4 text-emerald-400" />,
      accent: 'border-emerald-900/40 text-emerald-300',
      activeRing: 'ring-2 ring-emerald-500 border-emerald-500/50 bg-emerald-950/20'
    },
    {
      key: 'trial',
      label: 'Free Trial',
      value: stats.trialGyms,
      icon: <Clock className="w-4 h-4 text-blue-400" />,
      accent: 'border-blue-900/40 text-blue-300',
      activeRing: 'ring-2 ring-blue-500 border-blue-500/50 bg-blue-950/20'
    },
    {
      key: 'expired',
      label: 'Expired',
      value: stats.expiredGyms,
      icon: <XCircle className="w-4 h-4 text-rose-400" />,
      accent: 'border-rose-900/40 text-rose-300',
      activeRing: 'ring-2 ring-rose-500 border-rose-500/50 bg-rose-950/20'
    },
    {
      key: 'suspended',
      label: 'Suspended',
      value: stats.suspendedGyms,
      icon: <AlertTriangle className="w-4 h-4 text-amber-400" />,
      accent: 'border-amber-900/40 text-amber-300',
      activeRing: 'ring-2 ring-amber-500 border-amber-500/50 bg-amber-950/20'
    }
  ];

  return (
    <section aria-label="Platform Overview Analytics" className="space-y-3.5">
      {/* Primary KPI Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => onSelectStatusFilter('all')}
          className="text-left bg-gradient-to-br from-slate-900 to-slate-900/70 border border-slate-800 hover:border-slate-700 rounded-2xl p-5 shadow-sm transition cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Total Registered Gyms
            </span>
            <div className="p-2 rounded-xl bg-brand-500/10 border border-brand-500/20 text-brand-400 group-hover:bg-brand-500/20 transition">
              <Building2 className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline justify-between mt-3">
            <span className="text-3xl font-black text-white tracking-tight">
              {stats.totalGyms.toLocaleString()}
            </span>
            <span className="text-xs font-semibold text-emerald-400">
              {activeRate}% active/trial
            </span>
          </div>
          <div className="w-full h-1.5 bg-slate-800 rounded-full mt-3 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-brand-500 to-emerald-400 rounded-full transition-all duration-500"
              style={{ width: `${Math.min(100, Math.max(0, activeRate))}%` }}
            />
          </div>
        </button>

        <div className="bg-gradient-to-br from-slate-900 to-slate-900/70 border border-slate-800 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Total Platform Members
            </span>
            <div className="p-2 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-400">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-black text-white tracking-tight mt-3">
            {stats.totalMembers.toLocaleString('en-IN')}
          </div>
          <p className="text-xs text-slate-400 mt-2">
            Enrolled members tracked across all gyms
          </p>
        </div>

        <div className="bg-gradient-to-br from-slate-900 to-slate-900/70 border border-slate-800 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Cumulative Fee Volume
            </span>
            <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
              <IndianRupee className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-black text-white tracking-tight mt-3">
            ₹{stats.totalRevenue.toLocaleString('en-IN')}
          </div>
          <p className="text-xs text-slate-400 mt-2">
            Total collections processed on GymStax
          </p>
        </div>
      </div>

      {/* Interactive Subscription Status Filter Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {statusCards.map((card) => {
          const isSelected = activeStatusFilter === card.key;
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => onSelectStatusFilter(isSelected ? 'all' : card.key)}
              className={`text-left bg-slate-900 rounded-xl p-3.5 border transition flex items-center justify-between cursor-pointer ${
                isSelected
                  ? card.activeRing
                  : `${card.accent} hover:bg-slate-800/70`
              }`}
            >
              <div>
                <span className="text-xs font-medium text-slate-400 block">{card.label}</span>
                <span className="text-xl font-extrabold text-white mt-0.5 block">
                  {card.value.toLocaleString()}
                </span>
              </div>
              <div className="p-2 rounded-lg bg-slate-950/70 border border-slate-800">
                {card.icon}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
};
