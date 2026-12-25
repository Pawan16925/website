import React from 'react';
import { useAuth } from '../../context/AuthContext';
import { useGym } from '../../context/GymContext';
import { Bell, Dumbbell, WifiOff } from 'lucide-react';

interface HeaderProps {
  onOpenNotifications: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onOpenNotifications }) => {
  const { currentGym, isOnline } = useAuth();
  const { notifications } = useGym();

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <header className="fixed top-0 left-0 right-0 z-40 w-full bg-slate-900 text-white shadow-md border-b border-slate-800">
      <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between">
        {/* App Branding & Gym Name */}
        <div className="flex items-center space-x-3">
          <img
            src="/logo.png"
            alt="GymStax Logo"
            width={40}
            height={40}
            className="w-10 h-10 rounded-xl object-cover shadow-lg ring-1 ring-white/10 shrink-0"
          />
          <div className="min-w-0">
            <h1 className="font-extrabold text-base text-white leading-tight tracking-tight">
              GymStax
            </h1>
            <p className="text-xs text-slate-400 truncate max-w-[190px] sm:max-w-md flex items-center gap-1 mt-0.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
              <span className="truncate">{currentGym?.gym_name || 'My Gym'}</span>
            </p>
          </div>
        </div>

        {/* Right Action Icons */}
        <div className="flex items-center space-x-2.5">
          {/* Offline / Reconnecting Warning Pill (Only shown when verified connectivity drops) */}
          {!isOnline && (
            <div className="flex items-center space-x-1.5 px-2.5 py-1 rounded-xl bg-amber-500/15 border border-amber-500/30 text-[11px] font-bold text-amber-300">
              <WifiOff className="w-3.5 h-3.5" />
              <span>Reconnecting</span>
            </div>
          )}

          {/* Notifications Bell */}
          <button
            onClick={onOpenNotifications}
            className="relative p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 active:scale-95 text-slate-300 hover:text-white transition-all border border-slate-700 min-h-[42px] min-w-[42px] flex items-center justify-center cursor-pointer"
            title="Notifications"
            aria-label="Notifications"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 bg-rose-500 text-white font-bold text-[9px] rounded-full flex items-center justify-center animate-pulse shadow-sm">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>
        </div>
      </div>
    </header>
  );
};
