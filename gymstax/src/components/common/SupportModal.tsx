import React from 'react';
import { useAuth } from '../../context/AuthContext';
import {
  X,
  Headphones,
  Phone,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  HelpCircle,
  ExternalLink,
  Clock,
  CheckCircle2
} from 'lucide-react';
import { triggerSoftHaptic } from '../../utils/haptics';
import { useAccessibleModal } from '../../hooks/useAccessibleModal';

interface SupportModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const SupportModal: React.FC<SupportModalProps> = ({ isOpen, onClose }) => {
  const { currentGym, currentUser } = useAuth();

  useAccessibleModal(isOpen, onClose);

  if (!isOpen) return null;

  const supportPhone = '+918816925215';
  const gymName = currentGym?.gym_name || 'GymStax Gym';
  const ownerName = currentUser?.owner_name || 'Gym Owner';

  const whatsappMessage = encodeURIComponent(
    `Hello GymStax Support Team, I am ${ownerName} from ${gymName}. I need assistance with my GymStax account.`
  );
  const whatsappUrl = `https://wa.me/918816925215?text=${whatsappMessage}`;

  const handleCall = () => {
    triggerSoftHaptic();
    window.location.href = `tel:${supportPhone}`;
  };

  const handleWhatsApp = () => {
    triggerSoftHaptic();
    window.open(whatsappUrl, '_blank');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="24x7 Chat and Call Support"
        className="bg-white rounded-3xl w-full max-w-md shadow-2xl flex flex-col overflow-hidden border border-slate-200"
      >
        {/* Header */}
        <div className="p-4 sm:p-5 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-brand-500/20 text-brand-400 flex items-center justify-center border border-brand-500/30">
              <Headphones className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold text-brand-400 tracking-wider">
                Priority Helpdesk
              </span>
              <h3 className="font-extrabold text-base sm:text-lg">24x7 Chat & Call Support</h3>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 bg-slate-50/50">
          {/* Status Chip */}
          <div className="p-3 bg-emerald-50 rounded-2xl border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between">
            <span className="flex items-center gap-1.5 font-bold">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              Live Support Engineers Online
            </span>
            <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
              Avg reply: &lt; 5 mins
            </span>
          </div>

          {/* Quick Action Channels */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              onClick={handleWhatsApp}
              className="p-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white flex flex-col items-center justify-center text-center shadow-md active:scale-95 transition-all cursor-pointer"
            >
              <MessageCircle className="w-6 h-6 mb-1 text-emerald-200" />
              <span className="font-extrabold text-xs">WhatsApp Chat</span>
              <span className="text-[10px] text-emerald-100 mt-0.5">+91 88169 25215</span>
            </button>

            <button
              onClick={handleCall}
              className="p-4 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white flex flex-col items-center justify-center text-center shadow-md active:scale-95 transition-all cursor-pointer"
            >
              <Phone className="w-6 h-6 mb-1 text-indigo-200" />
              <span className="font-extrabold text-xs">Direct Call</span>
              <span className="text-[10px] text-indigo-100 mt-0.5">8816925215</span>
            </button>
          </div>

          {/* Cloud Safety Guarantee */}
          <div className="p-3.5 bg-white rounded-2xl border border-slate-200 space-y-2 text-xs">
            <div className="flex items-center gap-2 font-bold text-slate-800">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>100% Cloud Protection & Security</span>
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Your member records, fees collected, and attendance logs are backed up in real time with enterprise-grade PostgreSQL encryption.
            </p>
          </div>

          {/* FAQ quick links */}
          <div className="space-y-1.5">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
              Frequently Answered
            </span>
            <div className="p-3 bg-white rounded-xl border border-slate-200 space-y-1.5 text-xs text-slate-700">
              <p className="font-semibold text-slate-900">How do members access their digital passes?</p>
              <p className="text-[11px] text-slate-500">
                Send them their digital membership pass and payment receipt directly over WhatsApp with one tap.
              </p>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-3 bg-white border-t border-slate-200 text-center">
          <button
            onClick={onClose}
            className="w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
