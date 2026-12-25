import React, { useState } from 'react';
import { useGym } from '../../context/GymContext';
import { useToast } from '../../context/ToastContext';
import { getUserFriendlyErrorMessage } from '../../utils/errorHandler';
import { Expense, ExpenseCategory } from '../../types';
import {
  X,
  Receipt,
  Plus,
  Trash2,
  Calendar,
  DollarSign,
  TrendingUp,
  TrendingDown,
  Building2,
  Zap,
  Users,
  Wrench,
  ShoppingBag,
  Sparkles,
  Search,
  Filter
} from 'lucide-react';
import { formatDisplayDate, getTodayDateString } from '../../utils/dateUtils';
import { triggerSoftHaptic } from '../../utils/haptics';

interface ExpenseTrackerModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const CATEGORY_ICONS: Record<ExpenseCategory, any> = {
  rent: Building2,
  salary: Users,
  electricity: Zap,
  equipment: Wrench,
  maintenance: Wrench,
  supplement: ShoppingBag,
  marketing: Sparkles,
  other: Receipt
};

export const ExpenseTrackerModal: React.FC<ExpenseTrackerModalProps> = ({ isOpen, onClose }) => {
  const { expenses, addExpense, deleteExpense, metrics } = useGym();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<'list' | 'add'>('list');
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  // Form states
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('rent');
  const [amount, setAmount] = useState('');
  const [paymentMode, setPaymentMode] = useState<'cash' | 'online' | 'cheque'>('cash');
  const [expenseDate, setExpenseDate] = useState(getTodayDateString());
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !amount || Number(amount) <= 0) {
      showToast({ type: 'error', message: 'Please enter a valid expense title and amount.' });
      return;
    }

    try {
      setIsSubmitting(true);
      await addExpense({
        title: title.trim(),
        category,
        amount: Number(amount),
        payment_mode: paymentMode,
        expense_date: expenseDate,
        notes: notes.trim() || undefined
      });

      triggerSoftHaptic();
      showToast({ type: 'success', title: 'Expense Added', message: `${title.trim()} (₹${Number(amount).toLocaleString('en-IN')}) recorded.` });
      setTitle('');
      setAmount('');
      setNotes('');
      setActiveTab('list');
    } catch (err: any) {
      const friendly = getUserFriendlyErrorMessage(err, 'Unable to record expense. Please try again.');
      showToast({ type: 'error', message: friendly });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Are you sure you want to delete this expense record?')) return;
    try {
      await deleteExpense(id);
      showToast({ type: 'info', message: 'Expense record deleted.' });
    } catch (err: any) {
      const friendly = getUserFriendlyErrorMessage(err, 'Unable to delete expense. Please try again.');
      showToast({ type: 'error', message: friendly });
    }
  };

  const filteredExpenses = expenses.filter((e) => {
    const q = search.toLowerCase().trim();
    if (selectedCategory !== 'all' && e.category !== selectedCategory) return false;
    if (!q) return true;
    return e.title.toLowerCase().includes(q) || (e.notes || '').toLowerCase().includes(q);
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl w-full max-w-xl shadow-2xl flex flex-col max-h-[92vh] overflow-hidden border border-slate-200">
        {/* Header */}
        <div className="p-4 sm:p-5 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-rose-500/20 text-rose-400 flex items-center justify-center border border-rose-500/30">
              <Receipt className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold text-rose-400 tracking-wider">
                Financial Management
              </span>
              <h3 className="font-extrabold text-base sm:text-lg">Gym Expense Tracker</h3>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Financial Net Profit Ribbon */}
        <div className="p-3.5 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white grid grid-cols-3 gap-2 text-center shrink-0 border-t border-white/10">
          <div className="p-2 rounded-xl bg-white/5 border border-white/10">
            <span className="text-[10px] text-slate-400 uppercase font-semibold block">Monthly Revenue</span>
            <span className="text-xs sm:text-sm font-black text-emerald-400 mt-0.5 block">
              ₹{metrics.monthCollectionTotal.toLocaleString('en-IN')}
            </span>
          </div>
          <div className="p-2 rounded-xl bg-white/5 border border-white/10">
            <span className="text-[10px] text-slate-400 uppercase font-semibold block">Total Expenses</span>
            <span className="text-xs sm:text-sm font-black text-rose-400 mt-0.5 block">
              ₹{metrics.monthExpenseTotal.toLocaleString('en-IN')}
            </span>
          </div>
          <div className="p-2 rounded-xl bg-white/5 border border-white/10">
            <span className="text-[10px] text-slate-400 uppercase font-semibold block">Net Profit</span>
            <span
              className={`text-xs sm:text-sm font-black mt-0.5 block ${
                metrics.netMonthProfit >= 0 ? 'text-emerald-300' : 'text-rose-400'
              }`}
            >
              ₹{metrics.netMonthProfit.toLocaleString('en-IN')}
            </span>
          </div>
        </div>

        {/* Tabs */}
        <div className="p-2 bg-slate-100 border-b border-slate-200 flex gap-2 shrink-0">
          <button
            onClick={() => setActiveTab('list')}
            className={`flex-1 py-2 px-3 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              activeTab === 'list'
                ? 'bg-white text-slate-900 shadow-xs border border-slate-200'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <Receipt className="w-4 h-4 text-slate-700" />
            <span>Expense Ledger</span>
            <span className="text-[11px] bg-slate-200 text-slate-800 font-extrabold px-1.5 py-0.2 rounded-full">
              {expenses.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('add')}
            className={`flex-1 py-2 px-3 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              activeTab === 'add'
                ? 'bg-white text-slate-900 shadow-xs border border-slate-200'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <Plus className="w-4 h-4 text-rose-600" />
            <span>Record New Expense</span>
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 bg-slate-50/50">
          {activeTab === 'list' && (
            <div className="space-y-3">
              {/* Search & Category Filter */}
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Search expenses..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-xl"
                  />
                </div>
                <select
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl font-semibold capitalize"
                >
                  <option value="all">All Categories</option>
                  <option value="rent">Rent</option>
                  <option value="salary">Trainer Salary</option>
                  <option value="electricity">Electricity / Utility</option>
                  <option value="equipment">Equipment / Repairs</option>
                  <option value="maintenance">Maintenance</option>
                  <option value="supplement">Supplements</option>
                  <option value="marketing">Marketing</option>
                  <option value="other">Other</option>
                </select>
              </div>

              {filteredExpenses.length === 0 ? (
                <div className="text-center py-12 px-4 bg-white rounded-2xl border border-dashed border-slate-200">
                  <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
                    <Receipt className="w-6 h-6" />
                  </div>
                  <h4 className="font-bold text-slate-800 text-sm">No Expenses Logged</h4>
                  <p className="text-xs text-slate-500 max-w-xs mx-auto mt-1 mb-4">
                    Track rent, electricity bills, trainer payouts, and equipment maintenance to see real net profit.
                  </p>
                  <button
                    onClick={() => setActiveTab('add')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl shadow-xs cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Record Expense
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredExpenses.map((exp) => {
                    const IconComponent = CATEGORY_ICONS[exp.category] || Receipt;
                    return (
                      <div
                        key={exp.id}
                        className="p-3.5 bg-white rounded-2xl border border-slate-200 shadow-2xs flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center shrink-0 border border-rose-100">
                            <IconComponent className="w-5 h-5" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <h4 className="font-extrabold text-sm text-slate-900 truncate">{exp.title}</h4>
                              <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 capitalize">
                                {exp.category}
                              </span>
                            </div>
                            <p className="text-xs text-slate-500 mt-0.5">
                              {formatDisplayDate(exp.expense_date)} • {(exp.payment_mode || 'cash').toUpperCase()}
                              {exp.notes && ` • ${exp.notes}`}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-black text-sm text-rose-600">
                            -₹{Number(exp.amount).toLocaleString('en-IN')}
                          </span>
                          <button
                            onClick={() => handleDelete(exp.id)}
                            className="p-1.5 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                            title="Delete Expense"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === 'add' && (
            <form onSubmit={handleAddExpense} className="space-y-3 bg-white p-4 rounded-2xl border border-slate-200">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Expense Title</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. November Shop Rent, Electricity Bill, Cable Repair"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-slate-300 focus:outline-none focus:border-rose-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                    className="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-slate-300 capitalize"
                  >
                    <option value="rent">Rent</option>
                    <option value="salary">Trainer Salary</option>
                    <option value="electricity">Electricity / Utility</option>
                    <option value="equipment">Equipment</option>
                    <option value="maintenance">Maintenance & Repairs</option>
                    <option value="supplement">Supplements</option>
                    <option value="marketing">Marketing</option>
                    <option value="other">Other</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min="1"
                    placeholder="0"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-bold rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Payment Mode</label>
                  <select
                    value={paymentMode}
                    onChange={(e) => setPaymentMode(e.target.value as any)}
                    className="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-slate-300 capitalize"
                  >
                    <option value="cash">Cash</option>
                    <option value="online">Online / UPI</option>
                    <option value="cheque">Cheque</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Expense Date</label>
                  <input
                    type="date"
                    required
                    value={expenseDate}
                    onChange={(e) => setExpenseDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Optional Notes</label>
                <input
                  type="text"
                  placeholder="e.g. Paid to building owner via Google Pay"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                />
              </div>

              <div className="pt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('list')}
                  className="flex-1 py-2.5 rounded-xl border border-slate-300 font-bold text-xs text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-xs shadow-md transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? 'Saving...' : 'Save Expense'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
