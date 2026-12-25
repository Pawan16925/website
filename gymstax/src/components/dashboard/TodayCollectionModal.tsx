import React, { useState } from 'react';
import { useGym } from '../../context/GymContext';
import { Payment } from '../../types';
import {
  X,
  Banknote,
  Globe,
  FileText
} from 'lucide-react';
import { formatDisplayDateTime } from '../../utils/dateUtils';
import { ReceiptModal } from '../receipt/ReceiptModal';

interface TodayCollectionModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const TodayCollectionModal: React.FC<TodayCollectionModalProps> = ({
  isOpen,
  onClose
}) => {
  const { payments, metrics } = useGym();
  const [selectedPayment, setSelectedPayment] = useState<Payment | null>(null);

  if (!isOpen) return null;

  const todayStr = new Date().toISOString().slice(0, 10);
  const todayPayments = payments.filter((p) => p.payment_date && p.payment_date.startsWith(todayStr));

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
        <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl flex flex-col max-h-[90vh] overflow-hidden border border-slate-200">
          {/* Header */}
          <div className="p-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
            <div>
              <span className="text-[10px] uppercase font-bold text-emerald-400 tracking-wider">
                Daily Revenue Ledger
              </span>
              <h3 className="font-extrabold text-base">Today's Collection Breakdown</h3>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 rounded-xl hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Today's Summary Banner */}
          <div className="p-4 bg-gradient-to-br from-emerald-600 to-teal-700 text-white shrink-0">
            <span className="text-xs text-emerald-100 font-semibold block">Total Revenue (Today)</span>
            <div className="flex items-baseline justify-between mt-1">
              <span className="text-2xl sm:text-3xl font-black">
                ₹{metrics.todayCollectionTotal.toLocaleString('en-IN')}
              </span>
              <span className="text-xs bg-white/20 px-2.5 py-1 rounded-full font-bold">
                {metrics.todayPaymentsCount} Payments
              </span>
            </div>

            {/* Mode Split Chips (Cash & Online) */}
            <div className="grid grid-cols-2 gap-2 mt-4 pt-3 border-t border-white/20 text-xs">
              <div className="bg-white/10 p-2.5 rounded-xl text-center">
                <span className="text-[10px] text-emerald-100 block flex items-center justify-center gap-1">
                  <Banknote className="w-3.5 h-3.5" /> Cash
                </span>
                <span className="font-extrabold text-sm sm:text-base">
                  ₹{metrics.todayCash.toLocaleString('en-IN')}
                </span>
              </div>
              <div className="bg-white/10 p-2.5 rounded-xl text-center">
                <span className="text-[10px] text-emerald-100 block flex items-center justify-center gap-1">
                  <Globe className="w-3.5 h-3.5" /> Online
                </span>
                <span className="font-extrabold text-sm sm:text-base">
                  ₹{metrics.todayOnline.toLocaleString('en-IN')}
                </span>
              </div>
            </div>
          </div>

          {/* Transaction List */}
          <div className="flex-1 overflow-y-auto p-4 space-y-2 bg-slate-50">
            <div className="flex justify-between items-center text-xs text-slate-500 font-bold mb-1">
              <span>Today's Transactions ({todayPayments.length})</span>
              <span>Tap to View Receipt</span>
            </div>

            {todayPayments.length === 0 ? (
              <div className="text-center py-10 text-slate-400 text-xs bg-white rounded-2xl border border-slate-200">
                No payments recorded today yet. (₹0)
              </div>
            ) : (
              todayPayments.map((p) => (
                <div
                  key={p.id}
                  onClick={() => setSelectedPayment(p)}
                  className="p-3 bg-white hover:bg-emerald-50/50 rounded-2xl border border-slate-200 cursor-pointer text-xs space-y-1 transition-all shadow-soft-sm"
                >
                  <div className="flex justify-between items-center">
                    <span className="font-bold text-slate-900">{p.member_name}</span>
                    <span className="font-black text-emerald-700 text-sm">
                      ₹{Number(p.amount_paid).toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="flex justify-between items-center text-[11px] text-slate-500">
                    <span>
                      {p.receipt_number} • {(p.batch || 'Morning').toUpperCase()}
                    </span>
                    <span className="uppercase font-semibold text-slate-600">
                      {p.payment_mode}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {selectedPayment && (
        <ReceiptModal
          payment={selectedPayment}
          isOpen={!!selectedPayment}
          onClose={() => setSelectedPayment(null)}
        />
      )}
    </>
  );
};
