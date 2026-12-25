import React, { useState } from 'react';
import { useGym } from '../context/GymContext';
import { MembershipPlan } from '../types';
import { useToast } from '../context/ToastContext';
import { triggerSoftHaptic } from '../utils/haptics';
import { getUserFriendlyErrorMessage } from '../utils/errorHandler';
import {
  Layers,
  Plus,
  Trash2,
  Edit2,
  Check,
  X,
  Users,
  AlertCircle,
  Loader2
} from 'lucide-react';
import { AddMembershipPlanModal } from '../components/plan/AddMembershipPlanModal';

export const PlansView: React.FC = () => {
  const { plans, members, updateMembershipPlan, deleteMembershipPlan, dataError, refreshData } = useGym();
  const { showToast } = useToast();

  const [showAddModal, setShowAddModal] = useState(false);
  const [editingPlan, setEditingPlan] = useState<MembershipPlan | null>(null);
  const [editName, setEditName] = useState('');
  const [editPrice, setEditPrice] = useState<string>('0');
  const [editAdmission, setEditAdmission] = useState<string>('0');
  const [editMonths, setEditMonths] = useState<string>('1');
  const [editDesc, setEditDesc] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const [deletingPlanId, setDeletingPlanId] = useState<string | null>(null);

  const handleStartEdit = (plan: MembershipPlan) => {
    setEditingPlan(plan);
    setEditName(plan.name);
    setEditPrice(String(plan.price));
    setEditAdmission(String(plan.admission_fee || 0));
    setEditMonths(String(plan.duration_months || Math.max(1, Math.round(plan.duration_days / 30))));
    setEditDesc(plan.description || '');
  };

  const handleSaveEdit = async () => {
    if (!editingPlan) return;
    if (!editName.trim()) {
      showToast({ type: 'error', message: 'Plan name is required.' });
      return;
    }

    const numPrice = parseFloat(editPrice) || 0;
    const numAdmission = parseFloat(editAdmission) || 0;
    const numMonths = parseInt(editMonths, 10) || 1;

    setIsSaving(true);
    triggerSoftHaptic();
    try {
      await updateMembershipPlan(editingPlan.id, {
        name: editName.trim(),
        price: numPrice,
        admission_fee: numAdmission,
        duration_months: numMonths,
        duration_days: numMonths * 30,
        description: editDesc.trim()
      });

      showToast({
        type: 'success',
        title: 'Plan Updated',
        message: `${editName.trim()} updated successfully.`
      });
      setEditingPlan(null);
    } catch (err: any) {
      showToast({
        type: 'error',
        message: getUserFriendlyErrorMessage(err, 'Unable to update plan. Please try again.')
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleStatus = async (plan: MembershipPlan) => {
    triggerSoftHaptic();
    const newStatus = plan.status === 'active' ? 'inactive' : 'active';
    try {
      await updateMembershipPlan(plan.id, { status: newStatus });
      showToast({
        type: 'info',
        message: `${plan.name} is now ${newStatus}.`
      });
    } catch (err: any) {
      showToast({
        type: 'error',
        message: getUserFriendlyErrorMessage(err, 'Unable to change plan status.')
      });
    }
  };

  const handleDelete = async (planId: string) => {
    triggerSoftHaptic();
    try {
      await deleteMembershipPlan(planId);
      setDeletingPlanId(null);
      showToast({
        type: 'info',
        title: 'Plan Removed',
        message: 'Plan has been deleted.'
      });
    } catch (err: any) {
      showToast({
        type: 'error',
        message: getUserFriendlyErrorMessage(err, 'Unable to delete plan. Please try again.')
      });
    }
  };

  return (
    <div className="space-y-4">
      {/* Network Alert / Retry Banner */}
      {dataError && (
        <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-amber-600" />
            <span>{dataError}</span>
          </div>
          <button
            onClick={() => refreshData()}
            className="px-3 py-1.5 bg-amber-200 hover:bg-amber-300 font-bold rounded-xl text-xs transition-colors cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Top Title Bar */}
      <div className="flex items-center justify-between px-1">
        <div>
          <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">Membership Plans</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {plans.length} pricing tier{plans.length !== 1 ? 's' : ''} available
          </p>
        </div>
        <button
          onClick={() => setShowAddModal(true)}
          className="py-2.5 px-4 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-extrabold text-xs flex items-center space-x-1.5 shadow-md shadow-amber-600/30 active:scale-95 transition-all cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Add Plan</span>
        </button>
      </div>

      {/* Plan Cards Grid */}
      <div className="space-y-3">
        {plans.length === 0 ? (
          <div className="p-10 bg-white rounded-3xl border border-slate-200 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
              <Layers className="w-6 h-6" />
            </div>
            <div>
              <p className="font-extrabold text-sm text-slate-900">No membership plans yet</p>
              <p className="text-xs text-slate-400 mt-0.5">
                Create pricing plans (e.g. 1 Month, 3 Months, Annual Pass).
              </p>
            </div>
            <button
              onClick={() => setShowAddModal(true)}
              className="py-2.5 px-4 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs inline-flex items-center space-x-1.5 shadow-md shadow-amber-600/30 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>+ Add First Plan</span>
            </button>
          </div>
        ) : (
          plans.map((plan) => {
            const enrolledCount = members.filter((m) => m.plan_id === plan.id).length;

            return (
              <div
                key={plan.id}
                className={`p-4 bg-white rounded-2xl border transition-all space-y-3 ${
                  plan.status === 'active'
                    ? 'border-slate-200/90 shadow-soft-sm'
                    : 'border-slate-200 opacity-60 bg-slate-50'
                }`}
              >
                <div className="flex items-start justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-extrabold text-base text-slate-900">{plan.name}</h3>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          plan.status === 'active'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {plan.status === 'active' ? 'Active' : 'Inactive'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Duration: <strong>{plan.duration_months} Month{plan.duration_months > 1 ? 's' : ''}</strong> ({plan.duration_days} days)
                    </p>
                  </div>

                  <div className="text-right">
                    <span className="text-xl font-black text-slate-900">
                      ₹{Number(plan.price).toLocaleString('en-IN')}
                    </span>
                    {Number(plan.admission_fee || 0) > 0 && (
                      <p className="text-[11px] text-slate-400">
                        +₹{plan.admission_fee} admission
                      </p>
                    )}
                  </div>
                </div>

                {plan.description && (
                  <p className="text-xs text-slate-600 bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                    {plan.description}
                  </p>
                )}

                <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
                  <div className="flex items-center gap-1.5 text-slate-500">
                    <Users className="w-3.5 h-3.5 text-brand-600" />
                    <span>{enrolledCount} member{enrolledCount !== 1 ? 's' : ''} on this plan</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleToggleStatus(plan)}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 font-semibold text-[11px] cursor-pointer"
                    >
                      {plan.status === 'active' ? 'Deactivate' : 'Activate'}
                    </button>

                    <button
                      onClick={() => handleStartEdit(plan)}
                      className="p-1.5 text-slate-500 hover:text-brand-600 rounded-lg hover:bg-slate-100 cursor-pointer"
                      title="Edit Plan"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>

                    <button
                      onClick={() => setDeletingPlanId(plan.id)}
                      className="p-1.5 text-slate-500 hover:text-rose-600 rounded-lg hover:bg-slate-100 cursor-pointer"
                      title="Delete Plan"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Edit Plan Modal */}
      {editingPlan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl p-5 space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="font-extrabold text-base text-slate-900">Edit Membership Plan</h3>
              <button
                onClick={() => setEditingPlan(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Plan Name</label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs font-bold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Months</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={editMonths}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === '' || /^\d+$/.test(val)) {
                        setEditMonths(val);
                      }
                    }}
                    placeholder="1"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Fee (₹)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={editPrice}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === '' || /^\d*(\.\d{0,2})?$/.test(val)) {
                        setEditPrice(val);
                      }
                    }}
                    placeholder="0"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Admission Fee (₹)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={editAdmission}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === '' || /^\d*(\.\d{0,2})?$/.test(val)) {
                      setEditAdmission(val);
                    }
                  }}
                  placeholder="0"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Description</label>
                <textarea
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  rows={2}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                />
              </div>

              <div className="pt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditingPlan(null)}
                  className="flex-1 py-2.5 rounded-xl border border-slate-300 text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveEdit}
                  disabled={isSaving}
                  className="flex-1 py-2.5 rounded-xl bg-brand-600 text-white text-xs font-bold flex items-center justify-center gap-1 shadow-md"
                >
                  {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <span>Save Changes</span>}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Plan Confirm */}
      {deletingPlanId && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-3xl w-full max-w-sm p-5 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
              <Trash2 className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-black text-slate-900 text-base">Delete Plan?</h3>
              <p className="text-xs text-slate-500 mt-1">
                Are you sure you want to delete this membership plan?
              </p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setDeletingPlanId(null)}
                className="flex-1 py-2.5 rounded-xl border border-slate-300 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                onClick={() => handleDelete(deletingPlanId)}
                className="flex-1 py-2.5 rounded-xl bg-rose-600 text-white text-xs font-bold"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Plan Modal */}
      {showAddModal && (
        <AddMembershipPlanModal
          isOpen={showAddModal}
          onClose={() => setShowAddModal(false)}
        />
      )}
    </div>
  );
};
