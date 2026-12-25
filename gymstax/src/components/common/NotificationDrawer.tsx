import React from 'react';
import { useGym } from '../../context/GymContext';
import { AppNotification } from '../../types';
import { X, Bell, Check, CheckCircle2, Clock, CreditCard, UserPlus, Megaphone, ShieldCheck } from 'lucide-react';
import { formatDisplayDateTime } from '../../utils/dateUtils';
import { useAccessibleModal } from '../../hooks/useAccessibleModal';
import { NotificationReaderModal } from './NotificationReaderModal';

interface NotificationDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectMember?: (memberId: string) => void;
}

export const NotificationDrawer: React.FC<NotificationDrawerProps> = ({
  isOpen,
  onClose,
  onSelectMember
}) => {
  const { notifications, acknowledgeNotification, clearAllNotifications } = useGym();
  const [showConfirmClear, setShowConfirmClear] = React.useState(false);
  const [readingNotif, setReadingNotif] = React.useState<AppNotification | null>(null);

  useAccessibleModal(isOpen && !readingNotif, onClose);

  if (!isOpen && !readingNotif) return null;

  const handleOpenNotification = (notif: AppNotification) => {
    if (notif.member_id && onSelectMember) {
      void acknowledgeNotification(notif.id);
      onSelectMember(notif.member_id);
      onClose();
      return;
    }

    // Snapshot notification for the reader dialog, then delete from Supabase inbox
    setReadingNotif(notif);
    void acknowledgeNotification(notif.id);
  };

  const getIcon = (type: string) => {
    switch (type) {
      case 'expiry':
        return <Clock className="w-4 h-4 text-amber-500" />;
      case 'payment':
        return <CreditCard className="w-4 h-4 text-emerald-500" />;
      case 'member':
        return <UserPlus className="w-4 h-4 text-brand-500" />;
      case 'renewal':
        return <ShieldCheck className="w-4 h-4 text-emerald-500" />;
      case 'broadcast':
        return <Megaphone className="w-4 h-4 text-blue-500" />;
      default:
        return <Bell className="w-4 h-4 text-slate-500" />;
    }
  };

  return (
    <>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-xs animate-in fade-in duration-200">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Notifications"
            className="w-full max-w-sm bg-white h-full shadow-2xl flex flex-col"
          >
            {/* Header */}
            <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-900 text-white">
              <div className="flex items-center space-x-2">
                <Bell className="w-5 h-5 text-brand-400" />
                <h2 className="font-bold text-base">Notifications</h2>
                <span className="text-xs bg-slate-800 text-slate-300 px-2 py-0.5 rounded-full">
                  {notifications.length}
                </span>
              </div>
              <button
                onClick={onClose}
                aria-label="Close notifications"
                className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Action Bar */}
            <div className="px-4 py-2 bg-slate-50 border-b border-slate-100 flex items-center justify-between text-xs">
              <span className="text-slate-500">Tap a notification to read &amp; acknowledge</span>
              {notifications.length > 0 && (
                <button
                  onClick={() => setShowConfirmClear(true)}
                  className="text-rose-600 hover:text-rose-700 font-semibold cursor-pointer shrink-0 ml-2"
                >
                  Clear All
                </button>
              )}
            </div>

            {/* Notifications List */}
            <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
              {notifications.length === 0 ? (
                <div className="text-center py-12 px-4">
                  <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
                    <Check className="w-6 h-6" />
                  </div>
                  <p className="text-sm font-semibold text-slate-700">All caught up!</p>
                  <p className="text-xs text-slate-400 mt-1">No pending alerts or notifications.</p>
                </div>
              ) : (
                notifications.map((notif) => (
                  <div
                    key={notif.id}
                    onClick={() => handleOpenNotification(notif)}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      notif.read
                        ? 'bg-slate-50 border-slate-100 opacity-75'
                        : 'bg-white border-brand-200 shadow-soft ring-1 ring-brand-100 hover:border-brand-300'
                    }`}
                  >
                    <div className="flex items-start space-x-2.5">
                      <div className="p-2 rounded-lg bg-slate-100 mt-0.5 shrink-0">
                        {getIcon(notif.type)}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2 mb-0.5">
                          <p className="text-xs font-bold text-slate-800 truncate">{notif.title}</p>
                          <span className="text-[10px] text-slate-400 shrink-0">
                            {formatDisplayDateTime(notif.created_at)}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 leading-snug line-clamp-2">{notif.message}</p>
                        <div className="flex items-center justify-between mt-2 pt-1.5 border-t border-slate-100">
                          <span className="text-[10px] font-semibold text-brand-600">
                            {notif.member_id ? 'Open Member Profile' : 'Open & Read'}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void acknowledgeNotification(notif.id);
                            }}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-emerald-50 text-slate-600 hover:text-emerald-700 text-[10px] font-bold transition cursor-pointer"
                            title="Acknowledge and remove notification"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Acknowledge</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Confirmation Modal for Clear All */}
          {showConfirmClear && (
            <div className="fixed inset-0 z-60 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
              <div className="bg-white rounded-2xl max-w-xs w-full p-5 shadow-2xl space-y-3 animate-in fade-in zoom-in-95">
                <h3 className="font-bold text-sm text-slate-900">Clear All Notifications?</h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Are you sure you want to permanently clear all your notifications? This action cannot be undone.
                </p>
                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    onClick={() => setShowConfirmClear(false)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 transition"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={async () => {
                      setShowConfirmClear(false);
                      await clearAllNotifications();
                    }}
                    className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition shadow-sm"
                  >
                    Yes, Clear All
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      <NotificationReaderModal
        notification={readingNotif}
        isOpen={!!readingNotif}
        onClose={() => setReadingNotif(null)}
      />
    </>
  );
};
