import React, { useState } from 'react';
import { Member } from '../../types';
import { useGym } from '../../context/GymContext';
import { useToast } from '../../context/ToastContext';
import { triggerSoftHaptic, triggerWarningHaptic } from '../../utils/haptics';
import { getUserFriendlyErrorMessage } from '../../utils/errorHandler';
import { Trash2, AlertCircle, Loader2 } from 'lucide-react';
import { useAccessibleModal } from '../../hooks/useAccessibleModal';

interface DeleteMemberConfirmModalProps {
  member: Member | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export const DeleteMemberConfirmModal: React.FC<DeleteMemberConfirmModalProps> = ({
  member,
  isOpen,
  onClose,
  onSuccess
}) => {
  const { deleteMember } = useGym();
  const { showToast } = useToast();

  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useAccessibleModal(isOpen && !!member && !isDeleting, onClose);

  if (!isOpen || !member) return null;

  const handleDelete = async () => {
    if (isDeleting) return;

    setIsDeleting(true);
    setDeleteError(null);
    triggerWarningHaptic();

    try {
      await deleteMember(member.id);
      showToast({
        type: 'success',
        title: 'Member Deleted',
        message: 'Member deleted successfully'
      });
      onSuccess?.();
      onClose();
    } catch (err: any) {
      const errMsg = getUserFriendlyErrorMessage(err, 'Unable to delete member. Please try again.');
      setDeleteError(errMsg);
      showToast({
        type: 'error',
        title: 'Delete Failed',
        message: errMsg
      });
      // Do NOT close the dialog on error. Keep it open with the error visible.
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs animate-in fade-in duration-200">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Delete Member Confirmation"
        className="bg-white rounded-3xl w-full max-w-sm p-5 sm:p-6 text-center space-y-4 shadow-2xl border border-slate-100"
      >
        <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center mx-auto shadow-sm">
          <Trash2 className="w-6 h-6" />
        </div>

        <div>
          <h3 className="font-black text-slate-900 text-base sm:text-lg">
            Delete Member?
          </h3>
          <p className="text-xs text-slate-500 mt-1 leading-relaxed">
            Are you sure you want to delete <strong className="text-slate-800">{member.member_name}</strong>? This action cannot be undone.
          </p>
        </div>

        {deleteError && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center space-x-2 text-left animate-in fade-in duration-150">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
            <span className="font-semibold leading-relaxed">{deleteError}</span>
          </div>
        )}

        <div className="flex gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => {
              if (!isDeleting) {
                setDeleteError(null);
                onClose();
              }
            }}
            disabled={isDeleting}
            className="flex-1 py-2.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer transition-colors"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={handleDelete}
            disabled={isDeleting}
            className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-bold flex items-center justify-center space-x-2 cursor-pointer shadow-md shadow-rose-600/25 active:scale-95 transition-all"
          >
            {isDeleting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-white" />
                <span>Deleting...</span>
              </>
            ) : (
              <span>Delete</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

export default DeleteMemberConfirmModal;
