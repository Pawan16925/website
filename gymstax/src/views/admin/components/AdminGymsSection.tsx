import React from 'react';
import { AdminGymRecord, GymStaxSubscriptionStatus } from '../../../types';
import { AdminTableSkeleton } from '../../../components/common/Skeleton';
import { GooglePagination } from '../../../components/common/GooglePagination';
import {
  formatSubscriptionDate,
  getSubscriptionDaysRemaining,
  getTrialDaysRemaining
} from '../../../utils/subscription';
import {
  AlertTriangle,
  ArrowUpDown,
  Building2,
  ChevronRight,
  Download,
  Loader2,
  RefreshCw,
  Search,
  Users,
  X
} from 'lucide-react';
import { FilterStatus } from './AdminStatsCards';

interface AdminGymsSectionProps {
  gyms: AdminGymRecord[];
  gymsLoading: boolean;
  gymsError: string | null;
  gymPage: number;
  gymTotalPages: number;
  gymTotalRecords: number;
  pageSize: number;
  searchQuery: string;
  statusFilter: FilterStatus;
  sortBy: 'created_at' | 'gym_name';
  exportingCsv: boolean;
  onSearchChange: (val: string) => void;
  onStatusFilterChange: (status: FilterStatus) => void;
  onSortChange: (sortBy: 'created_at' | 'gym_name') => void;
  onPageChange: (page: number) => void;
  onRetry: () => void;
  onExportCSV: () => void;
  onManageGym: (gym: AdminGymRecord) => void;
  getStatusBadge: (status: GymStaxSubscriptionStatus) => React.ReactNode;
}

export const AdminGymsSection: React.FC<AdminGymsSectionProps> = ({
  gyms,
  gymsLoading,
  gymsError,
  gymPage,
  gymTotalPages,
  gymTotalRecords,
  pageSize,
  searchQuery,
  statusFilter,
  sortBy,
  exportingCsv,
  onSearchChange,
  onStatusFilterChange,
  onSortChange,
  onPageChange,
  onRetry,
  onExportCSV,
  onManageGym,
  getStatusBadge
}) => {
  const hasActiveFilters = Boolean(searchQuery.trim() || statusFilter !== 'all');

  return (
    <div className="space-y-4">
      {/* Toolbar: Search, Sort, Status Filter & Export */}
      <section className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3.5 top-2.5 w-4 h-4 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search gyms by name, owner, email, phone..."
              aria-label="Search gyms"
              className="w-full pl-10 pr-9 py-2 bg-slate-950 border border-slate-800 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Clear search"
                className="absolute right-3 top-2.5 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex items-center flex-wrap gap-2.5">
            <div className="inline-flex items-center gap-1.5 bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-slate-300">
              <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
              <select
                value={sortBy}
                onChange={(e) => onSortChange(e.target.value as 'created_at' | 'gym_name')}
                aria-label="Sort gym directory"
                className="bg-transparent text-xs font-medium text-slate-200 focus:outline-none cursor-pointer"
              >
                <option value="created_at" className="bg-slate-900">Newest Joined</option>
                <option value="gym_name" className="bg-slate-900">Gym Name (A–Z)</option>
              </select>
            </div>

            <button
              type="button"
              onClick={onExportCSV}
              disabled={exportingCsv || gymsLoading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white rounded-xl text-xs font-semibold transition border border-slate-700 hover:border-slate-600 disabled:opacity-50 shadow-sm cursor-pointer"
              title="Export currently filtered gym owners to CSV"
            >
              {exportingCsv ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-400" />
              ) : (
                <Download className="w-3.5 h-3.5 text-emerald-400" />
              )}
              <span>Export CSV</span>
            </button>

            <div className="text-xs text-slate-400 font-medium px-1">
              <span className="text-white font-semibold">{gyms.length}</span> of {gymTotalRecords}
            </div>
          </div>
        </div>

        {/* Status Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
          {[
            { id: 'all', label: 'All Gyms' },
            { id: 'active', label: 'Active' },
            { id: 'trial', label: 'Free Trial' },
            { id: 'expired', label: 'Expired' },
            { id: 'suspended', label: 'Suspended' }
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onStatusFilterChange(tab.id as FilterStatus)}
              className={`px-3 py-1.5 rounded-lg font-medium whitespace-nowrap transition cursor-pointer ${
                statusFilter === tab.id
                  ? 'bg-brand-500 text-white shadow-sm'
                  : 'bg-slate-800/80 text-slate-400 hover:text-slate-200 hover:bg-slate-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </section>

      {/* Gym Owners Table (Desktop) + Cards (Mobile) */}
      <section className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow">
        {gymsLoading ? (
          <AdminTableSkeleton rows={6} />
        ) : gymsError ? (
          <div className="py-16 px-6 text-center text-slate-300 max-w-lg mx-auto">
            <div className="w-12 h-12 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center mx-auto mb-3 text-rose-400">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-white mb-1">Failed to Load Gym Owners</h3>
            <p className="text-xs text-rose-300/90 mb-4 font-mono bg-rose-500/10 p-3 rounded-xl border border-rose-500/20 text-left overflow-x-auto">
              {gymsError}
            </p>
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-2 px-4 py-2 bg-brand-500 hover:bg-brand-600 text-white rounded-xl text-xs font-semibold shadow transition cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Try Again</span>
            </button>
          </div>
        ) : gyms.length === 0 ? (
          <div className="py-16 px-4 text-center text-slate-400 space-y-3">
            <Building2 className="w-10 h-10 mx-auto text-slate-600" />
            <div>
              <p className="text-base font-semibold text-slate-300">No gym owners found</p>
              <p className="text-xs text-slate-500 mt-1">
                {hasActiveFilters
                  ? 'No gyms match your active search or status filter.'
                  : 'Registered gym accounts will appear here once signed up.'}
              </p>
            </div>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  onSearchChange('');
                  onStatusFilterChange('all');
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold transition cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Reset Filters</span>
              </button>
            )}
          </div>
        ) : (
          <div className="p-4 space-y-4">
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-800 bg-slate-900/60 text-xs font-semibold text-slate-400 uppercase tracking-wider">
                    <th className="py-3 px-4">Gym &amp; Address</th>
                    <th className="py-3 px-4">Owner Info</th>
                    <th className="py-3 px-4">Joined</th>
                    <th className="py-3 px-4">Expiry</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Members</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {gyms.map((gym) => {
                    const sub = gym.subscription;
                    const isTrial = gym.effectiveStatus === 'trial';
                    const isActive = gym.effectiveStatus === 'active';
                    const trialDays = getTrialDaysRemaining(sub);
                    const subDays = getSubscriptionDaysRemaining(sub);
                    const expiryDate = isTrial ? sub?.trial_ends_at : sub?.subscription_ends_at;

                    return (
                      <tr key={gym.id} className="hover:bg-slate-800/35 transition duration-150">
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-xl bg-brand-500/15 border border-brand-500/25 text-brand-300 font-bold text-xs flex items-center justify-center shrink-0">
                              {gym.gym_name.slice(0, 2).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <div className="font-semibold text-white truncate max-w-[200px]">
                                {gym.gym_name}
                              </div>
                              <div className="text-xs text-slate-400 truncate max-w-[220px]">
                                {gym.address || 'No address specified'}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="font-medium text-slate-200">{gym.owner.owner_name}</div>
                          <div className="text-xs text-slate-400">{gym.owner.email || '—'}</div>
                          <div className="text-xs text-brand-400 font-mono mt-0.5">
                            {gym.phone || gym.owner.phone || 'No phone'}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 text-xs text-slate-300 whitespace-nowrap">
                          {formatSubscriptionDate(gym.created_at)}
                        </td>

                        <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                          <div className="font-semibold text-white">
                            {formatSubscriptionDate(expiryDate)}
                          </div>
                          {isTrial && (
                            <div className="text-[11px] text-blue-400">
                              {trialDays} {trialDays === 1 ? 'day' : 'days'} left
                            </div>
                          )}
                          {isActive && subDays !== null && (
                            <div className="text-[11px] text-emerald-400">
                              {subDays} {subDays === 1 ? 'day' : 'days'} left
                            </div>
                          )}
                          {gym.effectiveStatus === 'expired' && (
                            <div className="text-[11px] text-rose-400">Expired</div>
                          )}
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {getStatusBadge(gym.effectiveStatus)}
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="text-white font-semibold flex items-center gap-1.5">
                            <Users className="w-3.5 h-3.5 text-slate-400" />
                            <span>{gym.memberCount}</span>
                          </div>
                        </td>

                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onManageGym(gym)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-brand-500 hover:text-white text-slate-200 rounded-lg text-xs font-semibold transition border border-slate-700 hover:border-brand-500 cursor-pointer"
                          >
                            <span>Manage / Renew</span>
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="md:hidden space-y-3">
              {gyms.map((gym) => {
                const sub = gym.subscription;
                const isTrial = gym.effectiveStatus === 'trial';
                const isActive = gym.effectiveStatus === 'active';
                const trialDays = getTrialDaysRemaining(sub);
                const subDays = getSubscriptionDaysRemaining(sub);
                const expiryDate = isTrial ? sub?.trial_ends_at : sub?.subscription_ends_at;

                return (
                  <div
                    key={gym.id}
                    className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-brand-500/15 border border-brand-500/25 text-brand-300 font-bold text-xs flex items-center justify-center shrink-0">
                          {gym.gym_name.slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <h4 className="font-bold text-sm text-white truncate">{gym.gym_name}</h4>
                          <p className="text-xs text-slate-400 truncate">
                            {gym.owner.owner_name} · {gym.phone || gym.owner.phone || 'No phone'}
                          </p>
                        </div>
                      </div>
                      {getStatusBadge(gym.effectiveStatus)}
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-slate-800/80 text-slate-400">
                      <div>
                        <span>Expiry: </span>
                        <strong className="text-slate-200">{formatSubscriptionDate(expiryDate)}</strong>
                        {isTrial && <span className="text-blue-400 ml-1">({trialDays}d)</span>}
                        {isActive && subDays !== null && <span className="text-emerald-400 ml-1">({subDays}d)</span>}
                      </div>
                      <div className="text-right">
                        <span>Members: </span>
                        <strong className="text-white">{gym.memberCount}</strong>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onManageGym(gym)}
                      className="w-full py-2 px-3 bg-slate-800 hover:bg-brand-500 text-slate-200 hover:text-white rounded-xl text-xs font-semibold transition flex items-center justify-center gap-1.5 border border-slate-700 cursor-pointer"
                    >
                      <span>Manage Subscription</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>

            <GooglePagination
              currentPage={gymPage}
              totalPages={gymTotalPages}
              totalRecords={gymTotalRecords}
              pageSize={pageSize}
              onPageChange={onPageChange}
              isLoading={gymsLoading}
            />
          </div>
        )}
      </section>
    </div>
  );
};
