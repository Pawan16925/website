import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { supabase, isSupabaseConfigured, getSupabaseConfigIssue } from '../../lib/supabase';
import { getUserFriendlyErrorMessage } from '../../utils/errorHandler';
import { FormSkeleton } from '../../components/common/Skeleton';
import {
  User,
  Dumbbell,
  Mail,
  Phone,
  MapPin,
  QrCode,
  Save,
  Trash2,
  AlertTriangle,
  ChevronLeft,
  CheckCircle2,
  LogOut,
  Loader2
} from 'lucide-react';

interface AccountSettingsViewProps {
  onBack: () => void;
}

export const AccountSettingsView: React.FC<AccountSettingsViewProps> = ({ onBack }) => {
  const {
    currentUser,
    currentGym,
    updateProfileAndGym,
    refreshUserData,
    deleteAccount,
    logOut,
    errorMessage
  } = useAuth();

  const [ownerName, setOwnerName] = useState(currentUser?.owner_name || '');
  const [phone, setPhone] = useState(currentUser?.phone || '');
  const [gymName, setGymName] = useState(currentGym?.gym_name || '');
  const [address, setAddress] = useState(currentGym?.address || '');
  const [upiId, setUpiId] = useState(currentGym?.upi_id || '');
  const [currencySymbol, setCurrencySymbol] = useState(currentGym?.currency_symbol || '₹');
  const [invoicePrefix, setInvoicePrefix] = useState(currentGym?.invoice_prefix || 'GYM');
  const [expiryAlertDays, setExpiryAlertDays] = useState<string>(
    String(currentGym?.expiry_alert_days ?? 7)
  );
  const [termsNote, setTermsNote] = useState(currentGym?.terms_note || '');

  const [isLoadingDetails, setIsLoadingDetails] = useState(!currentUser || !currentGym);
  const [isSaved, setIsSaved] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteConfirmationText, setDeleteConfirmationText] = useState('');

  // 1. Keep state synced when currentUser updates
  useEffect(() => {
    if (currentUser) {
      if (currentUser.owner_name) setOwnerName(currentUser.owner_name);
      if (currentUser.phone) setPhone(currentUser.phone);
    }
  }, [currentUser]);

  // 2. Keep state synced when currentGym updates
  useEffect(() => {
    if (currentGym) {
      if (currentGym.gym_name) setGymName(currentGym.gym_name);
      if (currentGym.address !== undefined) setAddress(currentGym.address || '');
      if (currentGym.upi_id !== undefined) setUpiId(currentGym.upi_id || '');
      if (currentGym.currency_symbol) setCurrencySymbol(currentGym.currency_symbol);
      if (currentGym.invoice_prefix) setInvoicePrefix(currentGym.invoice_prefix);
      if (currentGym.expiry_alert_days !== undefined) setExpiryAlertDays(String(currentGym.expiry_alert_days));
      if (currentGym.terms_note !== undefined) setTermsNote(currentGym.terms_note || '');
    }
  }, [currentGym]);

  // 3. Direct real-time fetch from database on mount to guarantee fresh details
  useEffect(() => {
    let isMounted = true;
    const fetchFreshSettings = async () => {
      try {
        if (!isSupabaseConfigured()) {
          if (isMounted) {
            setSaveError(getSupabaseConfigIssue() || 'Supabase is not configured.');
          }
          return;
        }

        const { data: { session }, error: sessErr } = await supabase.auth.getSession();
        if (sessErr) throw sessErr;

        const userId = session?.user?.id || currentUser?.id;
        if (!userId) return;

        // Fetch fresh profile from profiles table (matching SQL columns)
        const { data: prof, error: profErr } = await supabase
          .from('profiles')
          .select('owner_name, phone, email, role')
          .eq('id', userId)
          .maybeSingle();

        if (profErr) throw profErr;

        if (prof && isMounted) {
          if (prof.owner_name) setOwnerName(prof.owner_name);
          if (prof.phone) setPhone(prof.phone);
        }

        // Fetch fresh gym from gyms table (matching SQL columns)
        const { data: gymList, error: gymErr } = await supabase
          .from('gyms')
          .select('id, gym_name, address, phone, logo_url, upi_id, currency_symbol, expiry_alert_days, terms_note, invoice_prefix')
          .eq('owner_id', userId)
          .order('created_at', { ascending: false })
          .limit(1);

        if (gymErr) throw gymErr;

        if (gymList && gymList.length > 0 && isMounted) {
          const g = gymList[0];
          if (g.gym_name) setGymName(g.gym_name);
          if (g.address !== undefined) setAddress(g.address || '');
          if (g.upi_id !== undefined) setUpiId(g.upi_id || '');
          if (g.currency_symbol) setCurrencySymbol(g.currency_symbol);
          if (g.invoice_prefix) setInvoicePrefix(g.invoice_prefix);
          if (g.expiry_alert_days !== undefined) setExpiryAlertDays(String(g.expiry_alert_days));
          if (g.terms_note !== undefined) setTermsNote(g.terms_note || '');
        }

        if (refreshUserData) {
          await refreshUserData();
        }
      } catch (err) {
        console.warn('Error fetching fresh gym settings:', err);
        if (isMounted) {
          setSaveError(getUserFriendlyErrorMessage(err, 'Unable to load latest gym settings.'));
        }
      } finally {
        if (isMounted) setIsLoadingDetails(false);
      }
    };

    fetchFreshSettings();
    return () => {
      isMounted = false;
    };
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setSaveError(null);
    const parsedAlertDays = parseInt(expiryAlertDays, 10);
    const success = await updateProfileAndGym({
      ownerName: ownerName.trim(),
      phone: phone.trim(),
      gymName: gymName.trim(),
      address: address.trim(),
      upiId: upiId.trim(),
      currencySymbol: currencySymbol.trim(),
      invoicePrefix: invoicePrefix.trim().toUpperCase(),
      expiryAlertDays: !isNaN(parsedAlertDays) && parsedAlertDays > 0 ? parsedAlertDays : 7,
      termsNote: termsNote.trim()
    });
    setIsSaving(false);
    if (success) {
      setIsSaved(true);
      setTimeout(() => setIsSaved(false), 3000);
    } else {
      setSaveError(null);
    }
  };

  const activeSaveError = saveError || errorMessage;

  const handleDeleteAccount = async () => {
    if (deleteConfirmationText !== 'DELETE') return;
    await deleteAccount();
  };

  return (
    <div className="space-y-4">
      {/* Top Navigation */}
      <div className="flex items-center justify-between">
        <button
          onClick={onBack}
          className="text-xs font-bold text-brand-600 hover:text-brand-700 flex items-center space-x-1.5 py-1 cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>Back to More</span>
        </button>
        <button
          onClick={logOut}
          className="text-xs font-bold text-rose-600 hover:text-rose-700 flex items-center space-x-1.5 bg-rose-50 hover:bg-rose-100 px-3 py-1.5 rounded-xl border border-rose-200 transition-colors cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Log Out</span>
        </button>
      </div>

      <div className="space-y-0.5">
        <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
          Gym & Account Settings
        </h2>
        <p className="text-xs font-medium text-slate-500">
          Manage gym branding, address, billing details and expiry reminders.
        </p>
      </div>

      {isSaved && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs font-bold flex items-center space-x-2 animate-in fade-in duration-200">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>Settings saved successfully!</span>
        </div>
      )}

      {activeSaveError && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs font-bold flex items-center space-x-2 animate-in fade-in duration-200">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{activeSaveError}</span>
        </div>
      )}

      {/* Main Form */}
      {isLoadingDetails ? (
        <FormSkeleton />
      ) : (
        <form onSubmit={handleSave} className="bg-white p-5 rounded-3xl border border-slate-200 space-y-4 shadow-soft-sm">
          {/* Owner Details */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Owner Profile
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                  Owner Name *
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="text"
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    placeholder="e.g. John Doe"
                    required
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                  Owner Phone *
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="e.g. 9876543210"
                    required
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Gym Identity */}
          <div className="space-y-3 pt-2 border-t border-slate-100">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Gym Particulars
            </h3>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                Gym Name *
              </label>
              <div className="relative">
                <Dumbbell className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="text"
                  value={gymName}
                  onChange={(e) => setGymName(e.target.value)}
                  placeholder="e.g. FitZone Gym"
                  required
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 text-xs font-extrabold focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                Gym Physical Address
              </label>
              <div className="relative">
                <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="2nd Floor, Main Market..."
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                  UPI ID (for payments)
                </label>
                <div className="relative">
                  <QrCode className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="text"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="gym@upi"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                  Receipt Prefix
                </label>
                <input
                  type="text"
                  value={invoicePrefix}
                  onChange={(e) => setInvoicePrefix(e.target.value)}
                  placeholder="GYM"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 text-xs uppercase font-bold focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                  Expiry Alert Days
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={expiryAlertDays}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === '' || /^\d+$/.test(val)) {
                      setExpiryAlertDays(val);
                    }
                  }}
                  placeholder="7"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                Receipt Terms & Policy Note
              </label>
              <textarea
                value={termsNote}
                onChange={(e) => setTermsNote(e.target.value)}
                rows={2}
                placeholder="Memberships are non-transferable..."
                className="w-full p-3 rounded-xl border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 text-xs focus:outline-none focus:ring-2 focus:ring-brand-500 resize-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isSaving}
            className="w-full py-3.5 px-6 rounded-2xl bg-brand-600 hover:bg-brand-500 text-white font-extrabold text-xs flex items-center justify-center space-x-2 shadow-lg shadow-brand-600/30 cursor-pointer disabled:opacity-50"
          >
            {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>Save Gym Settings</span>
          </button>
        </form>
      )}

      {/* Danger Zone */}
      <div className="bg-rose-50/50 p-5 rounded-3xl border border-rose-200/80 space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-rose-700">
          Danger Zone
        </h3>
        <p className="text-xs text-slate-600">
          Deleting your gym account removes all members, payment histories, and membership plans permanently.
        </p>

        {!showDeleteConfirm ? (
          <button
            type="button"
            onClick={() => setShowDeleteConfirm(true)}
            className="py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs flex items-center space-x-1.5 cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
            <span>Delete Account & Gym Data</span>
          </button>
        ) : (
          <div className="p-4 bg-white rounded-2xl border border-rose-200 space-y-3">
            <p className="text-xs font-bold text-rose-800">
              Type <strong>DELETE</strong> below to confirm permanent deletion:
            </p>
            <input
              type="text"
              value={deleteConfirmationText}
              onChange={(e) => setDeleteConfirmationText(e.target.value)}
              placeholder="DELETE"
              className="w-full p-2.5 rounded-xl border border-rose-300 bg-white text-slate-900 placeholder:text-rose-300 text-xs font-mono uppercase focus:outline-none focus:ring-2 focus:ring-rose-500"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(false)}
                className="py-2 px-3 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteAccount}
                disabled={deleteConfirmationText !== 'DELETE'}
                className="py-2 px-4 rounded-xl bg-rose-600 disabled:opacity-40 text-white text-xs font-bold"
              >
                Permanently Delete
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
