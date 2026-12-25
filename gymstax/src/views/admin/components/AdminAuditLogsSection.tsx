import React from 'react';
import { AuditLogEntry } from '../../../services/adminService';
import { AdminTableSkeleton } from '../../../components/common/Skeleton';
import { GooglePagination } from '../../../components/common/GooglePagination';
import { formatDisplayDateTime } from '../../../utils/dateUtils';
import { AlertTriangle, RefreshCw, ShieldAlert } from 'lucide-react';

interface AdminAuditLogsSectionProps {
  logs: AuditLogEntry[];
  loading: boolean;
  error: string | null;
  page: number;
  totalPages: number;
  totalRecords: number;
  onPageChange: (page: number) => void;
  onRefresh: () => void;
}

export const AdminAuditLogsSection: React.FC<AdminAuditLogsSectionProps> = ({
  logs,
  loading,
  error,
  page,
  totalPages,
  totalRecords,
  onPageChange,
  onRefresh
}) => {
  return (
    <section className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-6 shadow-xl space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-brand-400" />
            <span>Security &amp; Financial Audit Logs</span>
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Immutable ledger of financial, subscription, deletion, and broadcast actions.
          </p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {loading ? (
        <AdminTableSkeleton rows={6} />
      ) : error ? (
        <div className="py-12 px-4 text-center space-y-3">
          <AlertTriangle className="w-8 h-8 text-rose-400 mx-auto" />
          <p className="text-sm font-bold text-white">Failed to Load Audit Logs</p>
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
        <div className="py-12 text-center text-slate-500 text-xs">
          No audit log records found yet. Ensure the latest <code className="text-slate-300">schema.sql</code> migration has been applied in Supabase.
        </div>
      ) : (
        <div className="space-y-3">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400 uppercase tracking-wider">
                  <th className="py-2.5 px-3">Timestamp</th>
                  <th className="py-2.5 px-3">Action</th>
                  <th className="py-2.5 px-3">Entity</th>
                  <th className="py-2.5 px-3">Role</th>
                  <th className="py-2.5 px-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-950/60">
                    <td className="py-2.5 px-3 text-slate-400 whitespace-nowrap">
                      {formatDisplayDateTime(log.created_at)}
                    </td>
                    <td className="py-2.5 px-3 font-mono font-semibold text-emerald-300">
                      {log.action}
                    </td>
                    <td className="py-2.5 px-3 text-slate-200">
                      {log.entity_type}
                      {log.entity_id ? (
                        <span className="text-slate-500 font-mono ml-1">
                          ({log.entity_id.slice(0, 8)})
                        </span>
                      ) : null}
                    </td>
                    <td className="py-2.5 px-3 text-brand-300 font-medium">{log.actor_role}</td>
                    <td className="py-2.5 px-3 text-slate-400 max-w-xs truncate font-mono">
                      {JSON.stringify(log.details || {})}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <GooglePagination
            currentPage={page}
            totalPages={totalPages}
            totalRecords={totalRecords}
            pageSize={15}
            onPageChange={onPageChange}
            isLoading={loading}
          />
        </div>
      )}
    </section>
  );
};
