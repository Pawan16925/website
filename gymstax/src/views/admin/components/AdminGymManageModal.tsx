import React from 'react';
import { AdminGymRecord, GymStaxSubscriptionStatus } from '../../../types';
import { useAccessibleModal } from '../../../hooks/useAccessibleModal';
import { ADMIN_CONTACT_PHONE, formatSubscriptionDate } from '../../../utils/subscription';
import { WhatsAppNotificationResult } from '../../../services/whatsappService';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ExternalLink,
  Loader2,
  MessageCircle,
  X,
  XCircle
} from 'lucide-react';

interface AdminGymManageModalProps {
  selectedGym: AdminGymRecord | null;
  modalAction: 'activate' | 'extend' | 'suspend' | 'expire' | null;
  actionDurationDays: number;
  customEndDate: string;
  adminNotes: string;
  actionLoading: boolean;
  actionError: string | null;
  whatsAppPrompt: WhatsAppNotificationResult | null;
  onClose: () => void;
  onChangeAction: (action: 'activate' | 'extend' | 'suspend' | 'expire') => void;
  onChangeDurationDays: (days: number) => void;
  onChangeCustomEndDate: (date: string) => void;
  onChangeNotes: (notes: string) => void;
  onExecute: () => void;
  getStatusBadge: (status: GymStaxSubscriptionStatus) => React.ReactNode;
}

export const AdminGymManageModal: React.FC<AdminGymManageModalProps> = ({
  selectedGym,
  modalAction,
  actionDurationDays,
  customEndDate,
  adminNotes,
  actionLoading,
  actionError,
  whatsAppPrompt,
  onClose,
  onChangeAction,
  onChangeDurationDays,
  onChangeCustomEndDate,
  onChangeNotes,
  onExecute,
  getStatusBadge
}) => {
  useAccessibleModal(!!selectedGym && !actionLoading, onClose);

  if (!selectedGym) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Manage ${selectedGym.gym_name}`}
        className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto shadow-2xl animate-in fade-in zoom-in-95"
      >
        <div className="p-5 border-b border-slate-800 flex items-center justify-between sticky top-0 bg-slate-900/95 backdrop-blur z-10">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Building2 className="w-5 h-5 text-brand-400" />
              {selectedGym.gym_name}
            </h2>
            <p className="text-xs text-slate-400">
              Manage Subscription &amp; Operational Status
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 text-slate-400 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-lg transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {whatsAppPrompt && (
            <div className="p-4 bg-emerald-950/40 border border-emerald-500/40 rounded-xl space-y-2">
              <div className="flex items-center gap-2 text-emerald-400 font-bold text-xs uppercase tracking-wider">
                <CheckCircle2 className="w-4 h-4" />
                Subscription Renewed &amp; Owner Notified!
              </div>
              <p className="text-xs text-slate-300">
                {whatsAppPrompt.sentAutomatically
                  ? 'In-app and WhatsApp confirmations have been dispatched.'
                  : 'In-app confirmation delivered. Click below to send WhatsApp confirmation as well.'}
              </p>
              <a
                href={whatsAppPrompt.directUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 w-full py-2.5 px-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition shadow-lg shadow-emerald-900/30"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Send Renewal Message on WhatsApp</span>
                <ExternalLink className="w-3.5 h-3.5 ml-1" />
              </a>
            </div>
          )}

          <div className="p-4 bg-slate-950 border border-slate-800 rounded-xl space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Current Platform Status
              </span>
              {getStatusBadge(selectedGym.effectiveStatus)}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-2 border-t border-slate-800/80">
              <div>
                <span className="text-slate-400">Owner Name:</span>{' '}
                <span className="text-white font-medium">{selectedGym.owner.owner_name}</span>
              </div>
              <div>
                <span className="text-slate-400">Phone:</span>{' '}
                <span className="text-brand-400 font-mono font-medium">
                  {selectedGym.phone || selectedGym.owner.phone || 'N/A'}
                </span>
              </div>
              <div>
                <span className="text-slate-400">Registration Date:</span>{' '}
                <span className="text-white font-medium">{formatSubscriptionDate(selectedGym.created_at)}</span>
              </div>
              <div>
                <span className="text-slate-400">Total Members:</span>{' '}
                <span className="text-white font-medium">{selectedGym.memberCount} members</span>
              </div>
              <div>
                <span className="text-slate-400">Subscription Start:</span>{' '}
                <span className="text-white font-medium">
                  {formatSubscriptionDate(selectedGym.subscription?.subscription_started_at || selectedGym.subscription?.trial_started_at)}
                </span>
              </div>
              <div>
                <span className="text-slate-400">Subscription Expiry:</span>{' '}
                <span className="text-white font-semibold">
                  {formatSubscriptionDate(selectedGym.subscription?.subscription_ends_at || selectedGym.subscription?.trial_ends_at)}
                </span>
              </div>
            </div>

            {(selectedGym.phone || selectedGym.owner.phone) && (
              <div className="pt-2">
                <a
                  href={`https://wa.me/91${(selectedGym.phone || selectedGym.owner.phone).replace(/\D/g, '')}?text=${encodeURIComponent(
                    `Hello ${selectedGym.owner.owner_name}, this is GymStax Support (${ADMIN_CONTACT_PHONE}) regarding your gym "${selectedGym.gym_name}".`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 w-full py-2 px-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold transition"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Chat with Gym Owner on WhatsApp</span>
                </a>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
              Choose Subscription Action
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <button
                type="button"
                onClick={() => {
                  onChangeAction('activate');
                  onChangeDurationDays(30);
                }}
                className={`p-2.5 rounded-xl border text-xs font-semibold text-center transition cursor-pointer ${
                  modalAction === 'activate'
                    ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                    : 'bg-slate-800/60 border-slate-700 text-slate-300 hover:bg-slate-800'
                }`}
              >
                Activate / Renew
              </button>
              <button
                type="button"
                onClick={() => {
                  onChangeAction('extend');
                  onChangeDurationDays(30);
                }}
                className={`p-2.5 rounded-xl border text-xs font-semibold text-center transition cursor-pointer ${
                  modalAction === 'extend'
                    ? 'bg-blue-500/20 border-blue-500 text-blue-300'
                    : 'bg-slate-800/60 border-slate-700 text-slate-300 hover:bg-slate-800'
                }`}
              >
                Extend (+Days)
              </button>
              <button
                type="button"
                onClick={() => onChangeAction('suspend')}
                className={`p-2.5 rounded-xl border text-xs font-semibold text-center transition cursor-pointer ${
                  modalAction === 'suspend'
                    ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                    : 'bg-slate-800/60 border-slate-700 text-slate-300 hover:bg-slate-800'
                }`}
              >
                Suspend Access
              </button>
              <button
                type="button"
                onClick={() => onChangeAction('expire')}
                className={`p-2.5 rounded-xl border text-xs font-semibold text-center transition cursor-pointer ${
                  modalAction === 'expire'
                    ? 'bg-rose-500/20 border-rose-500 text-rose-300'
                    : 'bg-slate-800/60 border-slate-700 text-slate-300 hover:bg-slate-800'
                }`}
              >
                Expire Now
              </button>
            </div>
          </div>

          {modalAction === 'activate' && (
            <div className="p-4 bg-emerald-950/20 border border-emerald-900/40 rounded-xl space-y-3">
              <h3 className="text-xs font-semibold text-emerald-400 uppercase tracking-wider">
                Activate / Renew GymStax Subscription
              </h3>
              <p className="text-xs text-slate-300">
                Sets status to Active, sends an instant in-app renewal notification, and prepares WhatsApp confirmation ({ADMIN_CONTACT_PHONE}).
              </p>
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1.5">
                  Select Duration:
                </label>
                <div className="grid grid-cols-4 gap-2 text-xs">
                  {[
                    { days: 30, label: '1 Month' },
                    { days: 90, label: '3 Months' },
                    { days: 180, label: '6 Months' },
                    { days: 365, label: '1 Year' }
                  ].map((item) => (
                    <button
                      key={item.days}
                      type="button"
                      onClick={() => {
                        onChangeDurationDays(item.days);
                        onChangeCustomEndDate('');
                      }}
                      className={`py-1.5 rounded-lg border text-xs font-medium transition cursor-pointer ${
                        actionDurationDays === item.days && !customEndDate
                          ? 'bg-emerald-600 text-white border-emerald-500'
                          : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">
                  Or Custom Expiry Date:
                </label>
                <input
                  type="date"
                  value={customEndDate}
                  onChange={(e) => onChangeCustomEndDate(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>
            </div>
          )}

          {modalAction === 'extend' && (
            <div className="p-4 bg-blue-950/20 border border-blue-900/40 rounded-xl space-y-3">
              <h3 className="text-xs font-semibold text-blue-400 uppercase tracking-wider">
                Extend Current Subscription
              </h3>
              <p className="text-xs text-slate-300">
                Adds extra days onto current expiry date and notifies the gym owner in-app &amp; on WhatsApp.
              </p>
              <div className="grid grid-cols-4 gap-2 text-xs">
                {[
                  { days: 7, label: '+7 Days' },
                  { days: 15, label: '+15 Days' },
                  { days: 30, label: '+30 Days' },
                  { days: 60, label: '+60 Days' }
                ].map((item) => (
                  <button
                    key={item.days}
                    type="button"
                    onClick={() => onChangeDurationDays(item.days)}
                    className={`py-1.5 rounded-lg border text-xs font-medium transition cursor-pointer ${
                      actionDurationDays === item.days
                        ? 'bg-blue-600 text-white border-blue-500'
                        : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {modalAction === 'suspend' && (
            <div className="p-4 bg-amber-950/30 border border-amber-900/40 rounded-xl space-y-2">
              <h3 className="text-xs font-semibold text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" /> Suspend Gym Access
              </h3>
              <p className="text-xs text-slate-300">
                Blocks software access immediately. All member and billing records remain completely safe.
              </p>
            </div>
          )}

          {modalAction === 'expire' && (
            <div className="p-4 bg-rose-950/30 border border-rose-900/40 rounded-xl space-y-2">
              <h3 className="text-xs font-semibold text-rose-400 uppercase tracking-wider flex items-center gap-1.5">
                <XCircle className="w-4 h-4" /> Expire Subscription Now
              </h3>
              <p className="text-xs text-slate-300">
                Immediately expires subscription. The owner will see the subscription lock screen.
              </p>
            </div>
          )}

          {modalAction && (
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">
                Internal Admin Notes (Optional):
              </label>
              <textarea
                value={adminNotes}
                onChange={(e) => onChangeNotes(e.target.value)}
                placeholder="e.g. Paid ₹3,000 via UPI, 1-year annual plan, discount applied..."
                rows={2}
                className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-600 focus:outline-none focus:ring-1 focus:ring-brand-500"
              />
            </div>
          )}

          {actionError && (
            <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl text-xs text-rose-300">
              {actionError}
            </div>
          )}
        </div>

        <div className="p-5 border-t border-slate-800 flex items-center justify-end gap-3 sticky bottom-0 bg-slate-900/95 backdrop-blur">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-xl transition cursor-pointer"
          >
            Close
          </button>

          {modalAction && (
            <button
              type="button"
              onClick={onExecute}
              disabled={actionLoading}
              className={`px-5 py-2 text-white text-xs font-semibold rounded-xl transition flex items-center gap-2 shadow-lg disabled:opacity-50 cursor-pointer ${
                modalAction === 'activate'
                  ? 'bg-emerald-600 hover:bg-emerald-500 shadow-emerald-900/30'
                  : modalAction === 'extend'
                  ? 'bg-blue-600 hover:bg-blue-500 shadow-blue-900/30'
                  : modalAction === 'suspend'
                  ? 'bg-amber-600 hover:bg-amber-500 shadow-amber-900/30'
                  : 'bg-rose-600 hover:bg-rose-500 shadow-rose-900/30'
              }`}
            >
              {actionLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Processing...</span>
                </>
              ) : (
                <span>Confirm {modalAction.charAt(0).toUpperCase() + modalAction.slice(1)}</span>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
