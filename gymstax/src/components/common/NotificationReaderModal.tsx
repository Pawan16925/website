import React from 'react';
import { AppNotification } from '../../types';
import { useAccessibleModal } from '../../hooks/useAccessibleModal';
import { formatDisplayDateTime } from '../../utils/dateUtils';
import { Bell, CheckCircle2, Clock, CreditCard, Megaphone, ShieldCheck, X } from 'lucide-react';

interface NotificationReaderModalProps {
  notification: AppNotification | null;
  isOpen: boolean;
  onClose: () => void;
}

export const NotificationReaderModal: React.FC<NotificationReaderModalProps> = ({
  notification,
  isOpen,
  onClose
}) => {
  useAccessibleModal(isOpen && !!notification, onClose);

  if (!isOpen || !notification) return null;

  const getBadgeDetails = (type: AppNotification['type']) => {
    switch (type) {
      case 'broadcast':
        return {
          label: 'GymStax Admin Broadcast',
          icon: <Megaphone className="w-4 h-4 text-brand-400" />,
          pillClass: 'bg-brand-500/15 text-brand-300 border-brand-500/30'
        };
      case 'renewal':
        return {
          label: 'Subscription Update',
          icon: <ShieldCheck className="w-4 h-4 text-emerald-400" />,
          pillClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
        };
      case 'expiry':
        return {
          label: 'Expiry Alert',
          icon: <Clock className="w-4 h-4 text-amber-400" />,
          pillClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30'
        };
      case 'payment':
        return {
          label: 'Payment Reminder',
          icon: <CreditCard className="w-4 h-4 text-orange-400" />,
          pillClass: 'bg-orange-500/15 text-orange-300 border-orange-500/30'
        };
      default:
        return {
          label: 'System Notice',
          icon: <Bell className="w-4 h-4 text-blue-400" />,
          pillClass: 'bg-blue-500/15 text-blue-300 border-blue-500/30'
        };
    }
  };

  const badge = getBadgeDetails(notification.type);

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm animate-in fade-in duration-200">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={notification.title}
        className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden animate-in zoom-in-95 duration-200"
      >
        <div className="p-5 bg-slate-900 text-white flex items-start justify-between gap-3">
          <div className="space-y-2 min-w-0">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${badge.pillClass}`}
            >
              {badge.icon}
              <span>{badge.label}</span>
            </span>
            <h3 className="text-base sm:text-lg font-extrabold text-white leading-snug break-words">
              {notification.title}
            </h3>
            <p className="text-[11px] text-slate-400">
              Received {formatDisplayDateTime(notification.created_at)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close notification"
            className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 text-sm text-slate-700 leading-relaxed whitespace-pre-wrap break-words max-h-[45vh] overflow-y-auto">
            {notification.message}
          </div>

          <div className="flex items-center justify-between gap-3 pt-1">
            <span className="text-[11px] text-slate-400 font-medium">
              Acknowledged &amp; cleared from inbox
            </span>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-sm transition active:scale-95 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              <span>Done</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
