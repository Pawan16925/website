import React, { useState } from 'react';
import { Member, Payment, Batch, Gender } from '../../types';
import { useGym } from '../../context/GymContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { triggerSoftHaptic } from '../../utils/haptics';
import {
  X,
  Phone,
  Mail,
  MapPin,
  Calendar,
  CreditCard,
  RefreshCw,
  MessageCircle,
  Clock,
  AlertTriangle,
  CheckCircle,
  Trash2,
  Edit2,
  Save,
  Loader2,
  Link2,
  ExternalLink,
  AlertCircle
} from 'lucide-react';
import { getMemberPortalUrl } from '../../utils/portal';
import { getUserFriendlyErrorMessage } from '../../utils/errorHandler';
import { useAccessibleModal } from '../../hooks/useAccessibleModal';
import {
  formatDisplayDate,
  formatDisplayDateTime,
  getDaysRemaining,
  TODAY_ISO
} from '../../utils/dateUtils';
import { openWhatsAppChat, replacePlaceholders } from '../../utils/whatsapp';
import { ReceiptModal } from '../receipt/ReceiptModal';
import { RenewMemberModal } from './RenewMemberModal';
import { CollectFeeModal } from './CollectFeeModal';
import { DeleteMemberConfirmModal } from './DeleteMemberConfirmModal';
import { WhatsAppQuickSendModal } from '../dashboard/WhatsAppQuickSendModal';

interface MemberProfileModalProps {
  member: Member | null;
  isOpen: boolean;
  onClose: () => void;
  onRequestDelete?: (member: Member) => void;
}

export const MemberProfileModal: React.FC<MemberProfileModalProps> = ({
  member,
  isOpen,
  onClose,
  onRequestDelete
}) => {
  const { currentGym } = useAuth();
  const { payments, updateMember, templates } = useGym();
  const { showToast } = useToast();

  useAccessibleModal(isOpen && !!member, onClose);

  const [activeTab, setActiveTab] = useState<'overview' | 'payments'>('overview');
  const [selectedReceiptPayment, setSelectedReceiptPayment] = useState<Payment | null>(null);

  // Submodals
  const [showRenewModal, setShowRenewModal] = useState(false);
  const [showCollectFeeModal, setShowCollectFeeModal] = useState(false);
  const [showWhatsAppModal, setShowWhatsAppModal] = useState(false);
  const [modalView, setModalView] = useState<'details' | 'confirm_delete'>('details');

  // Edit Mode
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editBatch, setEditBatch] = useState<Batch>('morning');
  const [editGender, setEditGender] = useState<Gender>('male');
  const [editHeight, setEditHeight] = useState<string>('');
  const [editWeight, setEditWeight] = useState<string>('');
  const [editAddress, setEditAddress] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  if (!isOpen || !member) return null;

  if (modalView === 'confirm_delete') {
    return (
      <DeleteMemberConfirmModal
        member={member}
        isOpen={true}
        onClose={() => setModalView('details')}
        onSuccess={onClose}
      />
    );
  }

  const memberPayments = payments.filter((p) => p.member_id === member.id);
  const daysLeft = getDaysRemaining(member.membership_expiry_date || TODAY_ISO, TODAY_ISO);
  const dueAmount = Number(member.total_due_amount || 0);

  const getStatusBadge = () => {
    switch (member.status) {
      case 'active':
        return (
          <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-extrabold flex items-center gap-1">
            <CheckCircle className="w-3 h-3 text-emerald-600" />
            Active ({daysLeft}d left)
          </span>
        );
      case 'expiring_soon':
        return (
          <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 text-xs font-extrabold flex items-center gap-1 animate-pulse">
            <Clock className="w-3 h-3 text-amber-600" />
            Expiring {daysLeft === 0 ? 'Today' : `in ${daysLeft}d`}
          </span>
        );
      case 'expired':
        return (
          <span className="px-2.5 py-1 rounded-full bg-rose-100 text-rose-800 text-xs font-extrabold flex items-center gap-1">
            <AlertTriangle className="w-3 h-3 text-rose-600" />
            Expired ({Math.abs(daysLeft)}d ago)
          </span>
        );
      case 'payment_due':
        return (
          <span className="px-2.5 py-1 rounded-full bg-orange-100 text-orange-900 text-xs font-extrabold flex items-center gap-1">
            <AlertTriangle className="w-3 h-3 text-orange-600" />
            Due: ₹{dueAmount}
          </span>
        );
    }
  };

  const handleDirectWhatsApp = () => {
    triggerSoftHaptic();
    setShowWhatsAppModal(true);
  };

  const handleStartEdit = () => {
    setEditName(member.member_name);
    setEditPhone(member.phone);
    setEditBatch(member.batch);
    setEditGender(member.gender);
    setEditHeight(member.height ? String(member.height) : '');
    setEditWeight(member.weight ? String(member.weight) : '');
    setEditAddress(member.address || '');
    setEditNotes(member.notes || '');
    setIsEditing(true);
  };

  const handleSaveEdit = async () => {
    if (isSaving) return;
    triggerSoftHaptic();
    setIsSaving(true);
    try {
      await updateMember(member.id, {
        member_name: editName.trim(),
        phone: editPhone.trim(),
        batch: editBatch,
        gender: editGender,
        height: editHeight ? parseFloat(editHeight) : undefined,
        weight: editWeight ? parseFloat(editWeight) : undefined,
        address: editAddress.trim() || undefined,
        notes: editNotes.trim() || undefined
      });
      setIsEditing(false);
      showToast({
        type: 'success',
        title: 'Member Updated',
        message: `${editName.trim()}'s profile updated successfully.`
      });
    } catch (err: any) {
      const friendly = getUserFriendlyErrorMessage(err, 'Unable to update member. Please try again.');
      showToast({ type: 'error', message: friendly });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Member Profile"
          className="bg-white rounded-3xl w-full max-w-lg shadow-2xl flex flex-col max-h-[92vh] overflow-hidden border border-slate-200"
        >
          {/* Header Card */}
          <div className="p-4 sm:p-5 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white shrink-0">
            <div className="flex justify-between items-start">
              <div className="flex items-center space-x-3">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-brand-600 to-indigo-500 flex items-center justify-center text-white font-black text-lg shadow-lg">
                  {member.member_name.slice(0, 2).toUpperCase()}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base sm:text-lg font-black">{member.member_name}</h2>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-white/10 text-slate-300">
                      {member.member_id}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 mt-1">
                    {getStatusBadge()}
                    <span className="text-[11px] font-bold uppercase text-slate-300 bg-white/10 px-2 py-0.5 rounded-md">
                      {member.batch}
                    </span>
                  </div>
                </div>
              </div>
              <button
                onClick={onClose}
                className="p-1.5 rounded-xl hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Quick Action Buttons */}
            <div className="grid grid-cols-3 gap-2 mt-4 pt-3 border-t border-white/10">
              <button
                onClick={() => setShowRenewModal(true)}
                className="py-2 px-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs flex items-center justify-center space-x-1 shadow-md shadow-emerald-600/30 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Renew</span>
              </button>

              <button
                onClick={() => setShowCollectFeeModal(true)}
                disabled={dueAmount <= 0}
                className="py-2 px-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white font-extrabold text-xs flex items-center justify-center space-x-1 shadow-md shadow-indigo-600/30 cursor-pointer"
              >
                <CreditCard className="w-3.5 h-3.5" />
                <span>Collect Due</span>
              </button>

              <button
                onClick={handleDirectWhatsApp}
                className="py-2 px-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs flex items-center justify-center space-x-1 cursor-pointer"
              >
                <MessageCircle className="w-3.5 h-3.5 text-emerald-400" />
                <span>WhatsApp</span>
              </button>
            </div>
          </div>

          {/* Navigation Tabs */}
          <div className="px-5 border-b border-slate-200 bg-slate-50 flex space-x-6 text-xs font-bold shrink-0">
            <button
              onClick={() => setActiveTab('overview')}
              className={`py-3 border-b-2 transition-colors cursor-pointer ${
                activeTab === 'overview'
                  ? 'border-brand-600 text-brand-600'
                  : 'border-transparent text-slate-500 hover:text-slate-700'
              }`}
            >
              Overview & Details
            </button>
            <button
              onClick={() => setActiveTab('payments')}
              className={`py-3 border-b-2 transition-colors cursor-pointer ${
                activeTab === 'payments'
                  ? 'border-brand-600 text-brand-600'
                  : 'border-transparent text-slate-500 hover:text-slate-700'
              }`}
            >
              Payment History ({memberPayments.length})
            </button>
          </div>

          {/* Body Content */}
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {activeTab === 'overview' && !isEditing && (
              <>
                {/* Membership Details Card */}
                <div className="p-4 rounded-2xl bg-indigo-50/60 border border-indigo-100 space-y-2">
                  <div className="flex justify-between items-center text-xs">
                    <span className="font-semibold text-slate-500">Active Plan</span>
                    <span className="font-black text-indigo-900">{member.plan_name}</span>
                  </div>
                  <div className="flex justify-between items-center text-xs">
                    <span className="font-semibold text-slate-500">Validity</span>
                    <span className="font-bold text-slate-800">
                      {formatDisplayDate(member.membership_start_date)} -{' '}
                      {formatDisplayDate(member.membership_expiry_date)}
                    </span>
                  </div>
                  <div className="flex justify-between items-center text-xs">
                    <span className="font-semibold text-slate-500">Remaining</span>
                    <span className={`font-black ${daysLeft < 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                      {daysLeft < 0 ? `Expired ${Math.abs(daysLeft)} days ago` : `${daysLeft} days remaining`}
                    </span>
                  </div>
                </div>

                {/* Financial Summary */}
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">Total Paid</span>
                    <span className="text-lg font-black text-emerald-700 mt-0.5 block">
                      ₹{Number(member.total_amount_paid || 0).toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">Outstanding Due</span>
                    <span className={`text-lg font-black mt-0.5 block ${dueAmount > 0 ? 'text-rose-600' : 'text-slate-700'}`}>
                      ₹{dueAmount.toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>

                {/* Personal & Fitness Particulars */}
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2.5 text-xs">
                  <div className="flex justify-between items-center pb-2 border-b border-slate-200">
                    <span className="text-slate-500 font-semibold flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-slate-400" /> Phone
                    </span>
                    <a href={`tel:${member.phone}`} className="font-bold text-brand-600 hover:underline">
                      {member.phone}
                    </a>
                  </div>

                  <div className="flex justify-between items-center pb-2 border-b border-slate-200">
                    <span className="text-slate-500 font-semibold">Gender & Batch</span>
                    <span className="font-bold text-slate-800 capitalize">
                      {member.gender} • {member.batch}
                    </span>
                  </div>

                  <div className="flex justify-between items-center pb-2 border-b border-slate-200">
                    <span className="text-slate-500 font-semibold">Physical Stats</span>
                    <span className="font-bold text-slate-800">
                      {member.height ? `${member.height} cm` : '--'} / {member.weight ? `${member.weight} kg` : '--'}
                    </span>
                  </div>

                  {member.email && (
                    <div className="flex justify-between items-center pb-2 border-b border-slate-200">
                      <span className="text-slate-500 font-semibold flex items-center gap-1.5">
                        <Mail className="w-3.5 h-3.5 text-slate-400" /> Email
                      </span>
                      <span className="font-medium text-slate-700">{member.email}</span>
                    </div>
                  )}

                  {member.address && (
                    <div className="flex justify-between items-center pb-2 border-b border-slate-200">
                      <span className="text-slate-500 font-semibold flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-slate-400" /> Address
                      </span>
                      <span className="font-medium text-slate-700 text-right max-w-[200px] truncate">
                        {member.address}
                      </span>
                    </div>
                  )}

                  <div className="flex justify-between items-center">
                    <span className="text-slate-500 font-semibold flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" /> Joined On
                    </span>
                    <span className="font-medium text-slate-700">
                      {formatDisplayDate(member.joining_date)}
                    </span>
                  </div>
                </div>

                {member.notes && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-100 text-xs text-amber-900">
                    <span className="font-bold block mb-0.5">Notes:</span>
                    <p>{member.notes}</p>
                  </div>
                )}

                {/* Member Portal Link */}
                {member.portal_token && (
                  <div className="p-3 rounded-2xl bg-indigo-50/70 border border-indigo-100 flex items-center justify-between text-xs">
                    <div className="flex items-center space-x-2">
                      <Link2 className="w-4 h-4 text-indigo-600 shrink-0" />
                      <div>
                        <span className="font-bold text-indigo-950 block text-[11px]">Member Portal Pass</span>
                        <span className="text-[10px] text-indigo-600 block">Personalized self-service portal</span>
                      </div>
                    </div>
                    <div className="flex items-center space-x-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const url = getMemberPortalUrl(member.portal_token);
                          navigator.clipboard.writeText(url);
                          showToast({
                            type: 'info',
                            title: 'Link Copied',
                            message: 'Member portal URL copied to clipboard.'
                          });
                        }}
                        className="px-2.5 py-1 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-[11px] transition-colors cursor-pointer"
                      >
                        Copy Link
                      </button>
                      <a
                        href={getMemberPortalUrl(member.portal_token)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-1 rounded-xl bg-white border border-indigo-200 text-indigo-700 hover:bg-indigo-100 transition-colors"
                        title="Open Portal"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>
                )}

                {/* Edit & Delete Triggers */}
                <div className="pt-2 flex justify-between items-center">
                  <button
                    onClick={handleStartEdit}
                    className="text-xs font-bold text-brand-600 hover:text-brand-700 flex items-center gap-1 cursor-pointer"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    <span>Edit Profile</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (onRequestDelete) {
                        onRequestDelete(member);
                      } else {
                        setModalView('confirm_delete');
                      }
                    }}
                    className="text-xs font-bold text-rose-600 hover:text-rose-700 flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Member</span>
                  </button>
                </div>
              </>
            )}

            {/* EDIT FORM */}
            {activeTab === 'overview' && isEditing && (
              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Name</label>
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Phone</label>
                    <input
                      type="tel"
                      value={editPhone}
                      onChange={(e) => setEditPhone(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Batch</label>
                    <select
                      value={editBatch}
                      onChange={(e) => setEditBatch(e.target.value as Batch)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold"
                    >
                      <option value="morning">Morning</option>
                      <option value="noon">Noon</option>
                      <option value="evening">Evening</option>
                      <option value="night">Night</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Height (cm)</label>
                    <input
                      type="number"
                      value={editHeight}
                      onChange={(e) => setEditHeight(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Weight (kg)</label>
                    <input
                      type="number"
                      value={editWeight}
                      onChange={(e) => setEditWeight(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Address</label>
                  <input
                    type="text"
                    value={editAddress}
                    onChange={(e) => setEditAddress(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Notes</label>
                  <textarea
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    rows={2}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                  />
                </div>

                <div className="flex gap-2 pt-2">
                  <button
                    onClick={() => setIsEditing(false)}
                    className="flex-1 py-2 rounded-xl border border-slate-300 text-xs font-bold"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleSaveEdit}
                    disabled={isSaving}
                    className="flex-1 py-2 rounded-xl bg-brand-600 disabled:opacity-60 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-md cursor-pointer"
                  >
                    {isSaving ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <>
                        <Save className="w-3.5 h-3.5" />
                        <span>Save Changes</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}

            {/* PAYMENTS HISTORY TAB */}
            {activeTab === 'payments' && (
              <div className="space-y-2.5">
                {memberPayments.length === 0 ? (
                  <div className="text-center py-10 bg-slate-50 rounded-2xl border border-slate-200 p-4 text-xs text-slate-400">
                    No payment history recorded for this member.
                  </div>
                ) : (
                  memberPayments.map((p) => (
                    <div
                      key={p.id}
                      onClick={() => setSelectedReceiptPayment(p)}
                      className="p-3.5 rounded-2xl bg-slate-50 hover:bg-indigo-50/50 border border-slate-200 cursor-pointer transition-all space-y-1.5"
                    >
                      <div className="flex justify-between items-center text-xs">
                        <span className="font-extrabold text-slate-900">{p.receipt_number}</span>
                        <span className="font-black text-emerald-700">
                          ₹{Number(p.amount_paid).toLocaleString('en-IN')}
                        </span>
                      </div>
                      <div className="flex justify-between items-center text-[11px] text-slate-500">
                        <span>
                          {formatDisplayDateTime(p.payment_date)} • {(p.payment_mode).toUpperCase()}
                        </span>
                        {p.due_amount > 0 ? (
                          <span className="font-bold text-rose-600">Due: ₹{p.due_amount}</span>
                        ) : (
                          <span className="font-bold text-emerald-600">Fully Paid</span>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Submodals */}
      {showRenewModal && (
        <RenewMemberModal
          member={member}
          isOpen={showRenewModal}
          onClose={() => setShowRenewModal(false)}
        />
      )}

      {showCollectFeeModal && (
        <CollectFeeModal
          member={member}
          isOpen={showCollectFeeModal}
          onClose={() => setShowCollectFeeModal(false)}
        />
      )}

      {selectedReceiptPayment && (
        <ReceiptModal
          payment={selectedReceiptPayment}
          member={member}
          isOpen={!!selectedReceiptPayment}
          onClose={() => setSelectedReceiptPayment(null)}
        />
      )}

      {showWhatsAppModal && (
        <WhatsAppQuickSendModal
          member={member}
          isOpen={showWhatsAppModal}
          onClose={() => setShowWhatsAppModal(false)}
        />
      )}
    </>
  );
};
