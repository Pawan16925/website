import React, { useState, useEffect } from 'react';
import { Member } from '../../types';
import { useGym } from '../../context/GymContext';
import { useAuth } from '../../context/AuthContext';
import {
  X,
  MessageCircle,
  Copy,
  Check,
  Send,
  Eye,
  Edit3,
  Calendar,
  Layers,
  CreditCard,
  User,
  ChevronDown,
  ChevronUp,
  ExternalLink
} from 'lucide-react';
import { openWhatsAppChat, buildUniversalWhatsAppMessage } from '../../utils/whatsapp';
import { formatDisplayDate, getDaysRemaining, TODAY_ISO } from '../../utils/dateUtils';
import { getMemberPortalUrl } from '../../utils/portal';
import { triggerSoftHaptic } from '../../utils/haptics';

interface WhatsAppQuickSendModalProps {
  member: Member | null;
  isOpen: boolean;
  onClose: () => void;
  defaultTemplateKey?: 'expiry_reminder' | 'expired_notice' | 'due_reminder' | 'receipt' | 'payment_confirmation' | 'renewal_confirmation' | 'inactive_absentee';
}

export const WhatsAppQuickSendModal: React.FC<WhatsAppQuickSendModalProps> = ({
  member,
  isOpen,
  onClose,
  defaultTemplateKey = 'expiry_reminder'
}) => {
  const { currentGym } = useAuth();
  const { templates, payments } = useGym();

  const [selectedKey, setSelectedKey] = useState<string>(defaultTemplateKey);
  const [message, setMessage] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [viewMode, setViewMode] = useState<'preview' | 'edit'>('preview');
  const [showFullDetails, setShowFullDetails] = useState<boolean>(false);

  // Auto-select smartest template based on member's live account status
  useEffect(() => {
    if (member) {
      let key = defaultTemplateKey;
      if (member.status === 'expired') key = 'expired_notice';
      else if (member.status === 'payment_due') key = 'due_reminder';
      setSelectedKey(key);
    }
  }, [member, isOpen, defaultTemplateKey]);

  // Re-generate message whenever member, template, or gym settings update
  useEffect(() => {
    if (member) {
      const tpl = templates.find((t) => t.template_key === selectedKey) || templates[0];
      if (tpl) {
        const daysLeft = getDaysRemaining(member.membership_expiry_date || TODAY_ISO, TODAY_ISO);
        const memberPayments = payments.filter((p) => p.member_id === member.id);
        const latestPayment = memberPayments.length > 0 ? memberPayments[0] : undefined;

        const portalUrl = member.portal_token ? getMemberPortalUrl(member.portal_token) : '';

        const generated = buildUniversalWhatsAppMessage({
          member,
          gym: currentGym,
          payment: latestPayment,
          templateText: tpl.template_content,
          portalUrl,
          daysRemaining: daysLeft
        });

        setMessage(generated);
      }
    }
  }, [member, selectedKey, templates, currentGym, payments]);

  if (!isOpen || !member) return null;

  const handleSend = () => {
    triggerSoftHaptic();
    openWhatsAppChat(member.phone, message);
    onClose();
  };

  const handleCopy = () => {
    triggerSoftHaptic();
    navigator.clipboard.writeText(message);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const daysLeft = getDaysRemaining(member.membership_expiry_date || TODAY_ISO, TODAY_ISO);
  const dueAmount = Number(member.total_due_amount || 0);
  const portalUrl = member.portal_token ? getMemberPortalUrl(member.portal_token) : '';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl w-full max-w-lg shadow-2xl flex flex-col max-h-[92vh] overflow-hidden border border-slate-200">
        {/* Header */}
        <div className="px-5 py-4 bg-emerald-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-700/50 flex items-center justify-center text-emerald-200 font-extrabold text-sm border border-emerald-500/30">
              {member.member_name ? member.member_name.charAt(0).toUpperCase() : 'M'}
            </div>
            <div>
              <h3 className="font-extrabold text-sm sm:text-base tracking-tight flex items-center gap-1.5">
                <span>{member.member_name}</span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-800 text-emerald-200 border border-emerald-600/40">
                  {member.member_id || 'MEMBER'}
                </span>
              </h3>
              <p className="text-[11px] text-emerald-300 font-medium">
                WhatsApp: {member.phone}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-emerald-800 text-emerald-200 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Member Full Details Collapsible Bar */}
        <div className="bg-slate-50 border-b border-slate-200 px-4 py-2.5 shrink-0">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2 text-xs font-bold text-slate-700">
              <span className="px-2 py-0.5 rounded-md bg-slate-200 text-slate-800 font-mono text-[11px]">
                {member.plan_name || 'Standard Plan'}
              </span>
              <span className="text-slate-400">•</span>
              <span className="capitalize text-slate-600 text-[11px]">
                {member.batch} Batch
              </span>
              <span className="text-slate-400">•</span>
              <span className={`text-[11px] font-bold ${dueAmount > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
                {dueAmount > 0 ? `Due: ₹${dueAmount.toLocaleString('en-IN')}` : 'Paid'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowFullDetails(!showFullDetails)}
              className="text-[11px] font-bold text-emerald-700 hover:text-emerald-800 flex items-center space-x-0.5 cursor-pointer"
            >
              <span>{showFullDetails ? 'Hide Details' : 'Full Details'}</span>
              {showFullDetails ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>

          {/* Full Details Expandable Panel */}
          {showFullDetails && (
            <div className="mt-3 pt-3 border-t border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] animate-in fade-in duration-150">
              <div className="p-2 rounded-xl bg-white border border-slate-200">
                <span className="text-[10px] text-slate-400 font-bold uppercase block">Valid From</span>
                <span className="font-bold text-slate-800">{formatDisplayDate(member.membership_start_date)}</span>
              </div>
              <div className="p-2 rounded-xl bg-white border border-slate-200">
                <span className="text-[10px] text-slate-400 font-bold uppercase block">Valid Till</span>
                <span className="font-bold text-slate-800">{formatDisplayDate(member.membership_expiry_date)}</span>
              </div>
              <div className="p-2 rounded-xl bg-white border border-slate-200">
                <span className="text-[10px] text-slate-400 font-bold uppercase block">Days Remaining</span>
                <span className={`font-bold ${daysLeft < 0 ? 'text-rose-600' : daysLeft <= 7 ? 'text-amber-600' : 'text-emerald-600'}`}>
                  {daysLeft >= 0 ? `${daysLeft} days` : `Expired (${Math.abs(daysLeft)}d)`}
                </span>
              </div>
              <div className="p-2 rounded-xl bg-white border border-slate-200">
                <span className="text-[10px] text-slate-400 font-bold uppercase block">Total Paid</span>
                <span className="font-bold text-slate-800">₹{Number(member.total_amount_paid || 0).toLocaleString('en-IN')}</span>
              </div>
              {portalUrl && (
                <div className="col-span-2 sm:col-span-4 mt-1">
                  <a
                    href={portalUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center space-x-1 text-[11px] font-bold text-emerald-600 hover:underline"
                  >
                    <span>Member Pass & Receipt Portal Link</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Template Selector Tabs */}
        <div className="px-4 py-2 bg-slate-100/70 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
          <div className="flex gap-1.5 overflow-x-auto text-xs py-0.5">
            {templates.map((tpl) => (
              <button
                key={tpl.id}
                onClick={() => {
                  triggerSoftHaptic();
                  setSelectedKey(tpl.template_key);
                }}
                className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                  selectedKey === tpl.template_key
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                }`}
              >
                {tpl.template_name}
              </button>
            ))}
          </div>

          {/* Toggle View Mode */}
          <div className="flex bg-slate-200 p-0.5 rounded-xl shrink-0">
            <button
              onClick={() => setViewMode('preview')}
              className={`p-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                viewMode === 'preview' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
              title="WhatsApp Bubble View"
            >
              <Eye className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setViewMode('edit')}
              className={`p-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                viewMode === 'edit' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
              title="Edit Message Text"
            >
              <Edit3 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Message Content Area */}
        <div className="p-4 sm:p-5 flex-1 overflow-y-auto bg-slate-100">
          {viewMode === 'preview' ? (
            /* Authentic WhatsApp Chat Bubble Preview */
            <div className="max-w-md mx-auto">
              <div className="text-center mb-2">
                <span className="text-[10px] font-bold text-slate-500 bg-white/80 px-2 py-0.5 rounded-md shadow-2xs">
                  WhatsApp Preview
                </span>
              </div>
              <div className="p-4 rounded-2xl rounded-tr-none bg-[#DCF8C6] border border-[#C5E1A5] text-slate-900 shadow-sm relative text-xs leading-relaxed font-sans whitespace-pre-wrap">
                {message}
                <div className="flex items-center justify-end space-x-1 mt-2 text-[10px] text-emerald-800/60 font-semibold">
                  <span>{new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                  <span className="text-emerald-600 font-bold">✓✓</span>
                </div>
              </div>
              <div className="mt-2 text-center">
                <button
                  onClick={() => setViewMode('edit')}
                  className="text-[11px] font-bold text-emerald-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <Edit3 className="w-3 h-3" />
                  <span>Customize or edit text before sending</span>
                </button>
              </div>
            </div>
          ) : (
            /* Editable Textarea */
            <div>
              <div className="flex justify-between items-center mb-1.5">
                <label className="text-[11px] font-bold text-slate-600 uppercase">
                  Edit Message Text
                </label>
                <span className="text-[10px] text-slate-400">
                  {message.length} characters
                </span>
              </div>
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                rows={10}
                className="w-full p-3.5 bg-white border border-slate-300 rounded-2xl text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 leading-relaxed resize-none shadow-2xs"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Any modifications made here apply to this send only.
              </p>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-4 bg-white border-t border-slate-200 flex gap-2.5 shrink-0">
          <button
            onClick={handleCopy}
            className="px-4 py-3 rounded-2xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold text-xs flex items-center justify-center space-x-1.5 active:scale-95 transition-all cursor-pointer"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>

          <button
            onClick={handleSend}
            className="flex-1 py-3 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs flex items-center justify-center space-x-2 shadow-lg shadow-emerald-600/30 active:scale-95 transition-all cursor-pointer"
          >
            <Send className="w-4 h-4" />
            <span>Send on WhatsApp</span>
          </button>
        </div>
      </div>
    </div>
  );
};
