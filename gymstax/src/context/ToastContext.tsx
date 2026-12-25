import React, { createContext, useContext, useState, useCallback, useRef } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { triggerSoftHaptic } from '../utils/haptics';
import { getUserFriendlyErrorMessage } from '../utils/errorHandler';

export interface ToastItem {
  id: string;
  type: 'success' | 'error' | 'info';
  title?: string;
  message: string;
  duration?: number;
}

interface ToastContextType {
  showToast: (opts: { type?: 'success' | 'error' | 'info'; title?: string; message: string; duration?: number } | string) => void;
  showError: (error: unknown, fallback?: string, title?: string) => void;
  hideToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const lastToastRef = useRef<{ message: string; timestamp: number } | null>(null);

  const hideToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback((opts: { type?: 'success' | 'error' | 'info'; title?: string; message: string; duration?: number } | string) => {
    const rawMessage = typeof opts === 'string' ? opts : opts.message;
    const now = Date.now();

    // Prevent duplicate spam of identical toasts within 2.5 seconds
    if (lastToastRef.current && lastToastRef.current.message === rawMessage && (now - lastToastRef.current.timestamp) < 2500) {
      return;
    }
    lastToastRef.current = { message: rawMessage, timestamp: now };

    const id = `${now}_${Math.random().toString(36).substring(2, 7)}`;
    const toast: ToastItem = typeof opts === 'string'
      ? { id, type: 'info', message: opts, duration: 3500 }
      : {
          id,
          type: opts.type || 'info',
          title: opts.title,
          message: opts.message,
          duration: opts.duration ?? 3500
        };

    triggerSoftHaptic();
    setToasts((prev) => [...prev.slice(-2), toast]);

    if (toast.duration && toast.duration > 0) {
      setTimeout(() => {
        hideToast(id);
      }, toast.duration);
    }
  }, [hideToast]);

  const showError = useCallback((error: unknown, fallback?: string, title?: string) => {
    const friendlyMessage = getUserFriendlyErrorMessage(error, fallback);
    showToast({
      type: 'error',
      title: title || 'Error',
      message: friendlyMessage,
      duration: 4000
    });
  }, [showToast]);

  return (
    <ToastContext.Provider value={{ showToast, showError, hideToast }}>
      {children}
      {/* Toast Notification Container */}
      <div className="fixed top-4 left-0 right-0 z-50 pointer-events-none flex flex-col items-center space-y-2 px-4 max-w-md mx-auto">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto w-full flex items-start space-x-3 p-3.5 rounded-2xl shadow-xl border backdrop-blur-md animate-in slide-in-from-top-4 fade-in duration-200 ${
              t.type === 'success'
                ? 'bg-slate-900/95 text-white border-emerald-500/40 ring-1 ring-emerald-500/20'
                : t.type === 'error'
                ? 'bg-slate-900/95 text-white border-rose-500/40 ring-1 ring-rose-500/20'
                : 'bg-slate-900/95 text-white border-slate-700 ring-1 ring-slate-700/30'
            }`}
          >
            <div className="shrink-0 mt-0.5">
              {t.type === 'success' && <CheckCircle2 className="w-5 h-5 text-emerald-400" />}
              {t.type === 'error' && <AlertCircle className="w-5 h-5 text-rose-400" />}
              {t.type === 'info' && <Info className="w-5 h-5 text-brand-400" />}
            </div>
            <div className="flex-1 min-w-0">
              {t.title && (
                <p className="font-extrabold text-xs text-white leading-tight mb-0.5">
                  {t.title}
                </p>
              )}
              <p className="text-xs text-slate-300 leading-snug break-words">
                {t.message}
              </p>
            </div>
            <button
              onClick={() => hideToast(t.id)}
              className="shrink-0 p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              aria-label="Dismiss"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
};

export const useToast = () => {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
};
