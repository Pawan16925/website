import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Bell,
  Building2,
  CheckCircle2,
  Clock,
  Loader2,
  Megaphone,
  Search,
  Send,
  Sparkles,
  Users
} from 'lucide-react';

export interface NotificationDeliveryReceipt {
  logId?: string;
  count: number;
  target: 'all' | 'single';
  title: string;
  duplicate?: boolean;
  sentAt: string;
}

interface GymOption {
  id: string;
  gym_name: string;
  owner_name: string;
  phone?: string;
}

interface AdminNotificationComposerProps {
  notifTarget: 'all' | 'single';
  notifGymId: string;
  notifType: 'broadcast' | 'system' | 'expiry';
  notifTitle: string;
  notifMessage: string;
  notifSending: boolean;
  gymsList: GymOption[];
  deliveryError: string | null;
  lastReceipt: NotificationDeliveryReceipt | null;
  onChangeTarget: (target: 'all' | 'single') => void;
  onChangeGymId: (gymId: string) => void;
  onChangeType: (type: 'broadcast' | 'system' | 'expiry') => void;
  onChangeTitle: (title: string) => void;
  onChangeMessage: (msg: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  onGoToHistory: () => void;
}

export const AdminNotificationComposer: React.FC<AdminNotificationComposerProps> = ({
  notifTarget,
  notifGymId,
  notifType,
  notifTitle,
  notifMessage,
  notifSending,
  gymsList,
  deliveryError,
  lastReceipt,
  onChangeTarget,
  onChangeGymId,
  onChangeType,
  onChangeTitle,
  onChangeMessage,
  onSubmit,
  onGoToHistory
}) => {
  const [gymFilter, setGymFilter] = useState('');

  const filteredGyms = useMemo(() => {
    const q = gymFilter.trim().toLowerCase();
    if (!q) return gymsList;
    return gymsList.filter(
      (g) =>
        g.gym_name.toLowerCase().includes(q) ||
        g.owner_name.toLowerCase().includes(q) ||
        (g.phone || '').toLowerCase().includes(q)
    );
  }, [gymsList, gymFilter]);

  const selectedGym = gymsList.find((g) => g.id === notifGymId);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Composer Form */}
      <section className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xl space-y-5">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Send className="w-5 h-5 text-brand-400" />
            <span>Notification Delivery Center</span>
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Delivers alerts directly to gym owners&apos; dashboards in real time via Supabase Realtime + polling sync. Unread messages remain until acknowledged; broadcast history is audited separately.
          </p>
        </div>

        {deliveryError && (
          <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-200 text-xs flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-rose-300">Notification Not Delivered</p>
              <p className="mt-0.5">{deliveryError}</p>
            </div>
          </div>
        )}

        {lastReceipt && (
          <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-200 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-emerald-300">
                  Supabase Confirmed Delivery to {lastReceipt.count} Gym{lastReceipt.count === 1 ? '' : 's'}
                </p>
                <p className="text-emerald-200/80 mt-0.5">
                  &ldquo;{lastReceipt.title}&rdquo; queued at {lastReceipt.sentAt}
                  {lastReceipt.logId ? ` · Audit ID ${lastReceipt.logId.slice(0, 8)}` : ''}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onGoToHistory}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs shrink-0 transition cursor-pointer"
            >
              View History
            </button>
          </div>
        )}

        <form onSubmit={onSubmit} className="space-y-4">
          {/* Target Audience */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2">
              1. Target Audience
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label
                className={`p-3.5 rounded-xl border flex items-start gap-2.5 cursor-pointer transition ${
                  notifTarget === 'all'
                    ? 'bg-brand-500/15 border-brand-500 text-white'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                }`}
              >
                <input
                  type="radio"
                  name="notifTarget"
                  checked={notifTarget === 'all'}
                  onChange={() => onChangeTarget('all')}
                  className="mt-0.5 text-brand-500"
                />
                <div>
                  <span className="font-bold flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-brand-400" />
                    All Gym Owners
                  </span>
                  <span className="text-[11px] text-slate-400 block mt-0.5">
                    Platform-wide broadcast ({gymsList.length} registered)
                  </span>
                </div>
              </label>

              <label
                className={`p-3.5 rounded-xl border flex items-start gap-2.5 cursor-pointer transition ${
                  notifTarget === 'single'
                    ? 'bg-brand-500/15 border-brand-500 text-white'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                }`}
              >
                <input
                  type="radio"
                  name="notifTarget"
                  checked={notifTarget === 'single'}
                  onChange={() => onChangeTarget('single')}
                  className="mt-0.5 text-brand-500"
                />
                <div>
                  <span className="font-bold flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-blue-400" />
                    Individual Gym
                  </span>
                  <span className="text-[11px] text-slate-400 block mt-0.5">
                    Private direct alert to one gym owner
                  </span>
                </div>
              </label>
            </div>
          </div>

          {/* Single Gym Picker */}
          {notifTarget === 'single' && (
            <div className="space-y-2 p-3.5 rounded-xl bg-slate-950 border border-slate-800">
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider">
                Select Target Gym Owner
              </label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5 pointer-events-none" />
                <input
                  type="text"
                  value={gymFilter}
                  onChange={(e) => setGymFilter(e.target.value)}
                  placeholder="Quick filter gyms by name, owner, or phone..."
                  className="w-full pl-8 pr-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
                />
              </div>
              <select
                value={notifGymId}
                onChange={(e) => onChangeGymId(e.target.value)}
                required
                aria-label="Choose gym owner"
                className="w-full px-3 py-2.5 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
              >
                <option value="">-- Choose a registered gym ({filteredGyms.length}) --</option>
                {filteredGyms.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.gym_name} ({g.owner_name} {g.phone ? `• ${g.phone}` : ''})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Notification Category */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2">
              2. Notification Type
            </label>
            <div className="grid grid-cols-3 gap-2 text-xs">
              {[
                { id: 'broadcast', label: 'Announcement', icon: <Megaphone className="w-3.5 h-3.5" /> },
                { id: 'system', label: 'System Alert', icon: <Bell className="w-3.5 h-3.5" /> },
                { id: 'expiry', label: 'Billing Notice', icon: <Clock className="w-3.5 h-3.5" /> }
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onChangeType(item.id as 'broadcast' | 'system' | 'expiry')}
                  className={`py-2 px-2.5 rounded-xl border font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    notifType === item.id
                      ? 'bg-brand-500/20 border-brand-500 text-brand-300'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Title */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
                3. Notification Title
              </label>
              <span className="text-[11px] text-slate-500">{notifTitle.length}/140</span>
            </div>
            <input
              type="text"
              value={notifTitle}
              onChange={(e) => onChangeTitle(e.target.value)}
              maxLength={140}
              placeholder="e.g. Scheduled Maintenance Notice or New Feature Launch"
              required
              className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>

          {/* Message */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
                4. Message Body
              </label>
              <span className="text-[11px] text-slate-500">{notifMessage.length}/2000</span>
            </div>
            <textarea
              value={notifMessage}
              onChange={(e) => onChangeMessage(e.target.value)}
              maxLength={2000}
              placeholder="Write clear instructions or announcement details for gym owners..."
              required
              rows={4}
              className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>

          <button
            type="submit"
            disabled={notifSending}
            className="w-full py-3 bg-brand-500 hover:bg-brand-600 text-white font-bold rounded-xl text-xs transition flex items-center justify-center gap-2 shadow-lg shadow-brand-500/20 disabled:opacity-50 cursor-pointer"
          >
            {notifSending ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Confirming Supabase Delivery...</span>
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                <span>
                  {notifTarget === 'all'
                    ? 'Send Broadcast to All Gym Owners'
                    : selectedGym
                    ? `Send Notification to ${selectedGym.gym_name}`
                    : 'Send Notification'}
                </span>
              </>
            )}
          </button>
        </form>
      </section>

      {/* Right: Live Gym Owner Preview */}
      <aside className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4 shadow-xl">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-brand-400" />
            <span>Gym Owner Dashboard Preview</span>
          </h3>
          <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-800 text-slate-300">
            Live Preview
          </span>
        </div>

        <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-3">
          <div className="flex items-center justify-between text-[11px] font-bold text-indigo-300">
            <span className="flex items-center gap-1.5">
              <Megaphone className="w-3.5 h-3.5" />
              Platform Announcements
            </span>
            <span className="text-slate-500 font-normal">Just now</span>
          </div>

          <div className="p-3.5 rounded-xl bg-white text-slate-900 space-y-2.5 shadow">
            <div className="flex items-start gap-2.5">
              <div className="p-2 rounded-lg bg-indigo-100 text-indigo-700 shrink-0">
                {notifType === 'broadcast' ? (
                  <Megaphone className="w-4 h-4" />
                ) : notifType === 'expiry' ? (
                  <Clock className="w-4 h-4" />
                ) : (
                  <Bell className="w-4 h-4" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-extrabold text-xs text-slate-900 truncate">
                  {notifTitle.trim() || 'Notification Title Preview'}
                </p>
                <p className="text-[11px] text-slate-600 mt-0.5 line-clamp-3 whitespace-pre-wrap">
                  {notifMessage.trim() ||
                    'Your message will appear prominently at the top of the gym owner dashboard until they open or acknowledge it.'}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1 border-t border-slate-100">
              <span className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[10px] font-bold">
                Open &amp; Read
              </span>
              <span className="px-2.5 py-1 rounded-lg border border-slate-200 text-slate-600 text-[10px] font-bold">
                Acknowledge
              </span>
            </div>
          </div>

          <ul className="text-[11px] text-slate-400 space-y-1.5 pt-1">
            <li>• Pushed instantly via Supabase Realtime + 20s automatic polling fallback.</li>
            <li>• Persisted safely across logouts, restarts, and offline periods until opened.</li>
            <li>• Automatically removed from owner&apos;s inbox once read; retained here in audit history.</li>
          </ul>
        </div>
      </aside>
    </div>
  );
};
