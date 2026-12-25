import React, { useState } from 'react';
import { useGym } from '../context/GymContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { triggerSoftHaptic } from '../utils/haptics';
import { Payment } from '../types';
import {
  CreditCard,
  Search,
  Calendar,
  Banknote,
  Globe,
  FileText,
  Download,
  Loader2,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import { formatDisplayDate, formatDisplayDateTime, getTodayDateString } from '../utils/dateUtils';
import { ReceiptModal } from '../components/receipt/ReceiptModal';
import { exportPaymentsPDF } from '../utils/paymentsPdf';
import { GooglePagination } from '../components/common/GooglePagination';
import { CardListSkeleton } from '../components/common/Skeleton';
import { useDebounce } from '../hooks/useDebounce';

export const PaymentsView: React.FC = () => {
  const { payments, members, metrics, isDataLoading, dataError, refreshData } = useGym();
  const { currentGym } = useAuth();
  const { showToast } = useToast();

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [periodTab, setPeriodTab] = useState<'today' | 'week' | 'month' | 'pending' | 'all'>('today');
  const [selectedMode, setSelectedMode] = useState<string>('all');
  const [selectedPayment, setSelectedPayment] = useState<Payment | null>(null);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const pageSize = 10;

  // Reset to page 1 on filter or search changes
  React.useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearch, periodTab, selectedMode]);

  const todayPrefix = getTodayDateString();
  const monthPrefix = todayPrefix.slice(0, 7);

  // Filter payments
  const filteredPayments = payments.filter((payment) => {
    const q = debouncedSearch.toLowerCase().trim();
    const matchesSearch =
      !q ||
      (payment.member_name || '').toLowerCase().includes(q) ||
      (payment.receipt_number || '').toLowerCase().includes(q) ||
      (payment.batch || '').toLowerCase().includes(q) ||
      (payment.member_phone || '').includes(q);

    // Mode filter
    const matchesMode = selectedMode === 'all' || payment.payment_mode === selectedMode;

    // Period filter
    let matchesPeriod = true;
    const pDate = payment.payment_date || '';
    if (periodTab === 'today') {
      matchesPeriod = pDate.startsWith(todayPrefix);
    } else if (periodTab === 'month') {
      matchesPeriod = pDate.startsWith(monthPrefix);
    } else if (periodTab === 'pending') {
      matchesPeriod = (payment.due_amount || 0) > 0;
    } else if (periodTab === 'week') {
      matchesPeriod = true;
    }

    return matchesSearch && matchesMode && matchesPeriod;
  });

  const totalFilteredAmount = filteredPayments.reduce((sum, p) => sum + (Number(p.amount_paid) || 0), 0);
  const totalFilteredDue = filteredPayments.reduce((sum, p) => sum + (Number(p.due_amount) || 0), 0);

  const handleExportPDF = async () => {
    if (isExporting) return;
    setIsExporting(true);
    triggerSoftHaptic();
    try {
      let label = 'Today';
      if (periodTab === 'month') label = 'This Month';
      else if (periodTab === 'week') label = 'This Week';
      else if (periodTab === 'pending') label = 'Pending Dues';
      else if (periodTab === 'all') label = 'All Transactions';

      if (selectedMode !== 'all') {
        label += ` (${selectedMode.toUpperCase()} Only)`;
      }

      const filename = await exportPaymentsPDF({
        payments: filteredPayments,
        gym: currentGym,
        periodLabel: label
      });

      showToast({
        type: 'success',
        title: 'Report Downloaded',
        message: filename
      });
    } catch (err: any) {
      showToast({
        type: 'error',
        title: 'Export Failed',
        message: 'Could not generate report PDF.'
      });
    } finally {
      setIsExporting(false);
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

      {/* Title & PDF Export */}
      <div className="flex items-center justify-between px-1">
        <div>
          <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">Payments Ledger</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {payments.length} transaction{payments.length !== 1 ? 's' : ''} recorded
          </p>
        </div>
        <button
          onClick={handleExportPDF}
          disabled={isExporting || filteredPayments.length === 0}
          className="py-2.5 px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-extrabold text-xs flex items-center space-x-1.5 shadow-sm active:scale-95 transition-all cursor-pointer"
        >
          {isExporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
          <span className="hidden sm:inline">Export PDF</span>
          <span className="sm:hidden">PDF</span>
        </button>
      </div>

      {/* Hero Summary Card */}
      <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-indigo-900 via-indigo-950 to-slate-900 text-white shadow-soft">
        <div className="flex justify-between items-center text-xs text-indigo-200">
          <span className="uppercase font-bold tracking-wider">Filtered Revenue</span>
          <span className="bg-white/10 px-2.5 py-0.5 rounded-full font-semibold">
            {filteredPayments.length} transactions
          </span>
        </div>
        <div className="mt-2 flex items-baseline justify-between">
          <h2 className="text-3xl sm:text-4xl font-black text-white">
            ₹{totalFilteredAmount.toLocaleString('en-IN')}
          </h2>
          {totalFilteredDue > 0 && (
            <span className="text-xs font-bold text-rose-300 bg-rose-500/20 px-2 py-1 rounded-lg border border-rose-500/30">
              ₹{totalFilteredDue.toLocaleString('en-IN')} Due
            </span>
          )}
        </div>
      </div>

      {/* Period Filter Tabs */}
      <div className="flex gap-1.5 overflow-x-auto pb-1 text-xs">
        {[
          { id: 'today', label: "Today" },
          { id: 'month', label: 'This Month' },
          { id: 'pending', label: 'Pending Dues' },
          { id: 'all', label: 'All Time' }
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setPeriodTab(tab.id as any)}
            className={`px-3 py-1.5 rounded-full font-bold whitespace-nowrap transition-all cursor-pointer ${
              periodTab === tab.id
                ? 'bg-brand-600 text-white shadow-xs'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Search & Mode Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <div className="relative sm:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by member, receipt no, phone, batch..."
            className="w-full pl-10 pr-3 py-2.5 bg-white rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500"
          />
        </div>

        <select
          value={selectedMode}
          onChange={(e) => setSelectedMode(e.target.value)}
          className="px-3 py-2.5 bg-white rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-brand-500 cursor-pointer"
        >
          <option value="all">All Modes</option>
          <option value="cash">Cash Only</option>
          <option value="online">Online Only</option>
        </select>
      </div>

      {/* Transactions List */}
      <div className="space-y-2">
        {isDataLoading ? (
          <CardListSkeleton count={4} />
        ) : filteredPayments.length === 0 ? (
          <div className="p-10 bg-white rounded-3xl border border-slate-200 text-center space-y-2">
            <CreditCard className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="font-bold text-sm text-slate-700">No payment records found</p>
            <p className="text-xs text-slate-400">
              Payments collected during admission, renewal, or due clearance will show here.
            </p>
          </div>
        ) : (
          <>
            {filteredPayments
              .slice((currentPage - 1) * pageSize, currentPage * pageSize)
              .map((payment) => (
                <div
                  key={payment.id}
              onClick={() => setSelectedPayment(payment)}
              className="p-3.5 bg-white hover:bg-slate-50/80 rounded-2xl border border-slate-200/90 shadow-soft-sm cursor-pointer transition-all space-y-1.5"
            >
              <div className="flex justify-between items-center">
                <div className="flex items-center space-x-2">
                  <span className="font-extrabold text-xs text-slate-900">
                    {payment.member_name}
                  </span>
                  <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-slate-100 text-slate-600">
                    {payment.receipt_number}
                  </span>
                </div>
                <span className="font-black text-sm text-emerald-700">
                  ₹{Number(payment.amount_paid).toLocaleString('en-IN')}
                </span>
              </div>

              <div className="flex justify-between items-center text-[11px] text-slate-500">
                <div className="flex items-center space-x-2">
                  <span className="uppercase font-semibold text-slate-600">
                    {payment.payment_mode}
                  </span>
                  <span>•</span>
                  <span>{formatDisplayDate(payment.payment_date)}</span>
                  <span>•</span>
                  <span className="uppercase text-[10px] font-bold text-slate-600">
                    {payment.batch || 'Morning'}
                  </span>
                </div>

                {Number(payment.due_amount || 0) > 0 ? (
                  <span className="font-bold text-rose-600">
                    Due: ₹{Number(payment.due_amount).toLocaleString('en-IN')}
                  </span>
                ) : (
                  <span className="text-emerald-600 font-bold flex items-center gap-0.5">
                    <CheckCircle2 className="w-3 h-3" /> Paid
                  </span>
                )}
              </div>
            </div>
          ))}

          {/* Google-style Pagination */}
          <GooglePagination
            currentPage={currentPage}
            totalPages={Math.ceil(filteredPayments.length / pageSize) || 1}
            totalRecords={filteredPayments.length}
            pageSize={pageSize}
            onPageChange={(page) => setCurrentPage(page)}
          />
        </>
        )}
      </div>

      {/* Selected Receipt Modal */}
      {selectedPayment && (
        <ReceiptModal
          payment={selectedPayment}
          member={members.find((m) => m.id === selectedPayment.member_id)}
          isOpen={!!selectedPayment}
          onClose={() => setSelectedPayment(null)}
        />
      )}
    </div>
  );
};
