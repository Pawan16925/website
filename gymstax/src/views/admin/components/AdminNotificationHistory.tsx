import React from 'react';
import { AdminBroadcastLog } from '../../../types';
import { AdminHistorySkeleton } from '../../../components/common/Skeleton';
import { GooglePagination } from '../../../components/common/GooglePagination';
import { formatDisplayDateTime } from '../../../utils/dateUtils';
import {
  AlertTriangle,
  Bell,
  Building2,
  Edit3,
  Megaphone,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  X
} from 'lucide-react';

interface AdminNotificationHistoryProps {
  logs: AdminBroadcastLog[];
  loading: boolean;
  error: string | null;
  page: number;
  totalPages: number;
  totalRecords: number;
  pageSize: number;
  targetFilter: 'all' | 'broadcast' | 'single';
  searchQuery: string;
  onChangeTargetFilter: (filter: 'all' | 'broadcast' | 'single') => void;
  onChangeSearch: (q: string) => void;
  onPageChange: (page: number) => void;
  onRefresh: () => void;
  onEdit: (log: AdminBroadcastLog) => void;
  onRequestDelete: (id: string) => void;
  onGoToCompose: () => void;
}

export const AdminNotificationHistory: React.FC<AdminNotificationHistoryProps> = ({
  logs,
  loading,
  error,
  page,
  totalPages,
  totalRecords,
  pageSize,
  targetFilter,
  searchQuery,
  onChangeTargetFilter,
  onChangeSearch,
  onPageChange,
  onRefresh,
  onEdit,
  onRequestDelete,
  onGoToCompose
}) => {
  return (
    <section className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-6 space-y-4 shadow-xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
            <Bell className="w-5 h-5 text-brand-400" />
            <span>Sent Notifications Audit History</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>
              Retained permanently for platform auditing, independent of gym owners dismissing alerts.
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold transition self-start sm:self-auto cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onChangeSearch(e.target.value)}
            placeholder="Filter logs by title, message, or gym..."
            className="w-full pl-9 pr-8 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-500"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onChangeSearch('')}
              aria-label="Clear history filter"
              className="absolute right-2.5 top-2 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 text-xs">
          {[
            { id: 'all', label: 'All Logs' },
            { id: 'broadcast', label: 'Broadcasts' },
            { id: 'single', label: 'Single Gym' }
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChangeTargetFilter(tab.id as 'all' | 'broadcast' | 'single')}
              className={`px-3 py-1.5 rounded-lg font-medium transition cursor-pointer ${
                targetFilter === tab.id
                  ? 'bg-brand-500 text-white shadow-sm'
                  : 'bg-slate-950 border border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <AdminHistorySkeleton count={4} />
      ) : error ? (
        <div className="py-12 px-4 text-center space-y-3">
          <AlertTriangle className="w-8 h-8 text-rose-400 mx-auto" />
          <p className="text-sm font-bold text-white">Failed to Load Broadcast History</p>
          <p className="text-xs text-rose-300 max-w-md mx-auto">{error}</p>
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-brand-500 hover:bg-brand-600 text-white rounded-xl text-xs font-semibold transition cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      ) : logs.length === 0 ? (
        <div className="py-14 px-4 text-center space-y-3">
          <Bell className="w-10 h-10 text-slate-600 mx-auto" />
          <div>
            <p className="text-sm font-semibold text-slate-300">No sent notifications match</p>
            <p className="text-xs text-slate-500 mt-1">
              {searchQuery || targetFilter !== 'all'
                ? 'Try clearing your search or filter selection.'
                : 'Send an announcement to all gyms or a specific gym owner to start an audit log.'}
            </p>
          </div>
          {!searchQuery && targetFilter === 'all' && (
            <button
              type="button"
              onClick={onGoToCompose}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-brand-500 hover:bg-brand-600 text-white rounded-xl text-xs font-semibold transition cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Compose Notification</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {logs.map((notif) => (
            <div
              key={notif.id}
              className="p-4 bg-slate-950 border border-slate-800 rounded-xl space-y-2 text-xs hover:border-slate-700 transition"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center flex-wrap gap-2">
                  <span className="font-bold text-white text-sm">{notif.title}</span>
                  {notif.target === 'all' ? (
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-brand-500/10 text-brand-400 border border-brand-500/20 font-semibold flex items-center gap-1">
                      <Megaphone className="w-3 h-3" />
                      Broadcast · {notif.recipient_count} Gym{notif.recipient_count === 1 ? '' : 's'}
                    </span>
                  ) : (
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/20 font-semibold flex items-center gap-1">
                      <Building2 className="w-3 h-3" />
                      {notif.gym_name || 'Gym'} ({notif.owner_name || 'Owner'})
                    </span>
                  )}
                  <span className="text-[10px] px-2 py-0.5 rounded bg-slate-800 text-slate-400 font-mono">
                    {notif.type}
                  </span>
                  {notif.is_edited && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20 font-medium">
                      Edited
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <span className="text-[11px] text-slate-500">
                    {formatDisplayDateTime(notif.created_at)}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onEdit(notif)}
                      className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition cursor-pointer"
                      title="Edit Notification Title/Message"
                      aria-label="Edit notification"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRequestDelete(notif.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition cursor-pointer"
                      title="Delete Notification Log"
                      aria-label="Delete notification log"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              <p className="text-slate-300 whitespace-pre-wrap leading-relaxed">{notif.message}</p>
            </div>
          ))}

          <GooglePagination
            currentPage={page}
            totalPages={totalPages}
            totalRecords={totalRecords}
            pageSize={pageSize}
            onPageChange={onPageChange}
            isLoading={loading}
          />
        </div>
      )}
    </section>
  );
};
