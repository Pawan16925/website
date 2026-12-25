import React, { useState, useEffect, useRef } from 'react';
import { WifiOff, RefreshCw, AlertTriangle } from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import {
  ConnectivitySnapshot,
  getConnectivityStatus,
  subscribeConnectivity,
  verifyConnectivity
} from '../../utils/networkMonitor';

export const OfflineBanner: React.FC = () => {
  const [connectivity, setConnectivity] = useState<ConnectivitySnapshot>(() =>
    getConnectivityStatus()
  );
  const { showToast } = useToast();
  const prevStatusRef = useRef<ConnectivitySnapshot['status']>(connectivity.status);

  useEffect(() => {
    const unsubscribe = subscribeConnectivity((next) => {
      setConnectivity(next);
      const prev = prevStatusRef.current;

      if (next.status !== prev) {
        if (next.status === 'online' && prev !== 'online') {
          showToast({
            type: 'success',
            title: 'Connection Restored',
            message: 'Connected to GymStax cloud services.',
            duration: 4000
          });
        } else if (next.status === 'offline') {
          showToast({
            type: 'error',
            title: 'No Internet Connection',
            message: 'Your device appears offline. Please check your internet connection.',
            duration: 5000
          });
        } else if (next.status === 'server_unreachable') {
          showToast({
            type: 'error',
            title: 'Server Unreachable',
            message: 'Unable to reach GymStax server. Retrying automatically...',
            duration: 5000
          });
        }
        prevStatusRef.current = next.status;
      }
    });

    return unsubscribe;
  }, [showToast]);

  const handleManualCheck = async () => {
    const ok = await verifyConnectivity(true);
    if (!ok) {
      const latest = getConnectivityStatus();
      showToast({
        type: 'error',
        title: 'Connection Check',
        message:
          latest.status === 'offline'
            ? 'No internet connection. Please check your internet and try again.'
            : 'Still unable to reach the GymStax server. Please try again in a moment.',
        duration: 4000
      });
    }
  };

  if (connectivity.isOnline) {
    return null;
  }

  const isOffline = connectivity.status === 'offline';

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-0 left-0 right-0 z-50 w-full bg-slate-900/95 border-b border-rose-500/50 text-white px-3 sm:px-4 py-2 text-xs backdrop-blur-md shadow-xl animate-in slide-in-from-top duration-200"
    >
      <div className="max-w-4xl mx-auto flex items-center justify-between gap-2">
        <div className="flex items-center space-x-2 min-w-0">
          <div className="p-1 rounded-lg bg-rose-500/20 text-rose-400 shrink-0">
            {isOffline ? <WifiOff className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
          </div>
          <span className="font-semibold text-rose-200 truncate text-[11px] sm:text-xs">
            {isOffline
              ? 'No internet connection. Please check your internet and try again.'
              : 'Unable to reach GymStax server. Retrying connection...'}
          </span>
        </div>
        <button
          onClick={handleManualCheck}
          disabled={connectivity.isChecking}
          className="shrink-0 flex items-center space-x-1 px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 disabled:opacity-60 text-rose-200 border border-rose-500/30 text-[11px] font-bold transition-colors cursor-pointer"
        >
          <RefreshCw className={`w-3 h-3 ${connectivity.isChecking ? 'animate-spin' : ''}`} />
          <span>{connectivity.isChecking ? 'Checking...' : 'Retry'}</span>
        </button>
      </div>
    </div>
  );
};
