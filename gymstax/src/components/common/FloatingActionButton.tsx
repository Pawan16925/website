import React, { useState } from 'react';
import { Plus, UserPlus, CreditCard, Layers, Sparkles } from 'lucide-react';
import { triggerSoftHaptic } from '../../utils/haptics';

interface FloatingActionButtonProps {
  onAddMember: () => void;
  onCollectPayment: () => void;
  onAddPlan: () => void;
}

export const FloatingActionButton: React.FC<FloatingActionButtonProps> = ({
  onAddMember,
  onCollectPayment,
  onAddPlan
}) => {
  const [isOpen, setIsOpen] = useState(false);

  const handleToggle = () => {
    triggerSoftHaptic();
    setIsOpen((prev) => !prev);
  };

  const handleAction = (callback: () => void) => {
    triggerSoftHaptic();
    setIsOpen(false);
    callback();
  };

  return (
    <>
      {/* Frosted Glass Backdrop Overlay when speed dial is open */}
      {isOpen && (
        <div
          onClick={() => {
            triggerSoftHaptic();
            setIsOpen(false);
          }}
          className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs z-40 transition-opacity animate-in fade-in duration-200"
          aria-hidden="true"
        />
      )}

      {/* FAB Floating Container (Fixed above BottomNav) */}
      <div className="fixed bottom-20 right-4 sm:right-6 md:right-8 z-40 flex flex-col items-end pointer-events-none select-none">
        {/* Speed-dial Options Menu */}
        {isOpen && (
          <div className="flex flex-col items-end space-y-3 mb-3.5 pointer-events-auto animate-in slide-in-from-bottom-4 fade-in duration-200">
            {/* 1. Add Member */}
            <div
              onClick={() => handleAction(onAddMember)}
              className="flex items-center space-x-3 cursor-pointer group"
            >
              <div className="flex items-center space-x-2 px-3.5 py-1.5 rounded-xl bg-slate-900/95 text-white border border-slate-700/80 shadow-xl backdrop-blur-md group-hover:bg-slate-800 group-hover:border-slate-600 transition-all">
                <span className="text-xs font-black tracking-tight text-white">Add Member</span>
                <span className="text-[10px] font-semibold text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded-md border border-emerald-500/20">
                  New Admission
                </span>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-emerald-600 to-teal-400 text-white flex items-center justify-center shadow-lg shadow-emerald-600/40 border border-white/25 group-hover:scale-105 active:scale-90 transition-all duration-200">
                <UserPlus className="w-5 h-5 drop-shadow-xs" />
              </div>
            </div>

            {/* 2. Collect Payment */}
            <div
              onClick={() => handleAction(onCollectPayment)}
              className="flex items-center space-x-3 cursor-pointer group"
            >
              <div className="flex items-center space-x-2 px-3.5 py-1.5 rounded-xl bg-slate-900/95 text-white border border-slate-700/80 shadow-xl backdrop-blur-md group-hover:bg-slate-800 group-hover:border-slate-600 transition-all">
                <span className="text-xs font-black tracking-tight text-white">Collect Payment</span>
                <span className="text-[10px] font-semibold text-indigo-400 bg-indigo-500/10 px-1.5 py-0.5 rounded-md border border-indigo-500/20">
                  Fee / Due
                </span>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-brand-600 via-indigo-600 to-sky-500 text-white flex items-center justify-center shadow-lg shadow-indigo-600/40 border border-white/25 group-hover:scale-105 active:scale-90 transition-all duration-200">
                <CreditCard className="w-5 h-5 drop-shadow-xs" />
              </div>
            </div>

            {/* 3. Add Plan */}
            <div
              onClick={() => handleAction(onAddPlan)}
              className="flex items-center space-x-3 cursor-pointer group"
            >
              <div className="flex items-center space-x-2 px-3.5 py-1.5 rounded-xl bg-slate-900/95 text-white border border-slate-700/80 shadow-xl backdrop-blur-md group-hover:bg-slate-800 group-hover:border-slate-600 transition-all">
                <span className="text-xs font-black tracking-tight text-white">Add Plan</span>
                <span className="text-[10px] font-semibold text-amber-400 bg-amber-500/10 px-1.5 py-0.5 rounded-md border border-amber-500/20">
                  Pricing Tier
                </span>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-amber-500 to-orange-500 text-white flex items-center justify-center shadow-lg shadow-amber-500/40 border border-white/25 group-hover:scale-105 active:scale-90 transition-all duration-200">
                <Layers className="w-5 h-5 drop-shadow-xs" />
              </div>
            </div>
          </div>
        )}

        {/* Primary FAB Button */}
        <div className="relative">
          {/* Subtle Ambient Breathing Aura when closed */}
          {!isOpen && (
            <>
              <span className="absolute -inset-1 rounded-2xl bg-gradient-to-tr from-brand-500 via-indigo-500 to-violet-500 opacity-40 blur-md animate-pulse pointer-events-none -z-10" />
              <span className="absolute -inset-0.5 rounded-2xl bg-brand-400/30 animate-ping opacity-25 pointer-events-none -z-10 duration-1000" />
            </>
          )}

          <button
            onClick={handleToggle}
            className={`relative w-14 h-14 rounded-2xl flex items-center justify-center text-white pointer-events-auto active:scale-90 transition-all duration-300 cursor-pointer ${
              isOpen
                ? 'bg-slate-900 hover:bg-slate-800 shadow-2xl shadow-black/50 ring-4 ring-rose-500/20 border border-slate-700'
                : 'bg-gradient-to-tr from-brand-600 via-indigo-600 to-violet-500 hover:from-brand-500 hover:to-violet-400 shadow-[0_8px_25px_-4px_rgba(79,70,229,0.5)] hover:shadow-[0_12px_28px_-4px_rgba(79,70,229,0.65)] ring-4 ring-indigo-500/20 border border-white/25'
            }`}
            aria-label={isOpen ? 'Close quick actions' : 'Open quick actions'}
          >
            {!isOpen && (
              <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center shadow-xs border border-white ring-1 ring-amber-300/40">
                <Sparkles className="w-2.5 h-2.5" />
              </span>
            )}

            <Plus
              className={`w-6 h-6 transition-all duration-300 drop-shadow-xs ${
                isOpen ? 'rotate-45 text-rose-400 scale-110' : 'rotate-0 text-white scale-100'
              }`}
            />
          </button>
        </div>
      </div>
    </>
  );
};
