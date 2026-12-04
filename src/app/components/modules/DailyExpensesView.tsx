import { compareEntryDesc } from '../../utils/entrySort';
import React, { useRef, useState } from 'react';
import { useData } from '../../context/DataContext';
import { formatINR, formatDate, getTodayDate, EXPENSE_CATEGORIES } from '../../utils/formatters';
import { Expense } from '../../types';
import {
  WalletCards,
  Plus,
  Search,
  Calendar,
  Trash2,
  TrendingDown,
  Coins,
  ReceiptText,
} from 'lucide-react';

export const DailyExpensesView: React.FC = () => {
  const { expenses, addExpense, deleteExpense } = useData();

  const [search, setSearch] = useState('');
  const [selectedCat, setSelectedCat] = useState<string>('ALL');
  const [showAddModal, setShowAddModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const expenseRequestId = useRef('');

  // Form State
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<Expense['category']>('ELECTRICITY');
  const [amount, setAmount] = useState<number | ''>('');
  const [date, setDate] = useState(getTodayDate());
  const [paymentMode, setPaymentMode] = useState<Expense['paymentMode']>('UPI');
  const [paidTo, setPaidTo] = useState('');
  const [notes, setNotes] = useState('');

  const resetForm = () => {
    setTitle('');
    setCategory('ELECTRICITY');
    setAmount('');
    setDate(getTodayDate());
    setPaymentMode('UPI');
    setPaidTo('');
    setNotes('');
  };

  const handleOpenAdd = () => {
    resetForm();
    expenseRequestId.current = crypto.randomUUID();
    setShowAddModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !amount) return;

    setSubmitting(true);
    try {
      await addExpense({
        title: title.trim(),
        category,
        amount: Number(amount),
        date,
        paymentMode,
        paidTo: paidTo.trim(),
        notes: notes.trim(),
      }, expenseRequestId.current);
      expenseRequestId.current = '';
      setShowAddModal(false);
      resetForm();
    } catch (err) {
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  const today = getTodayDate();
  const currentMonth = today.substring(0, 7);

  const activeExpenses = expenses.filter((expense) => expense.status !== 'REVERSED');
  const todayTotal = activeExpenses
    .filter((e) => e.date === today)
    .reduce((sum, e) => sum + (e.amount || 0), 0);

  const monthTotal = activeExpenses
    .filter((e) => e.date && e.date.startsWith(currentMonth))
    .reduce((sum, e) => sum + (e.amount || 0), 0);

  const totalAllTime = activeExpenses.reduce((sum, e) => sum + (e.amount || 0), 0);

  const filteredExpenses = activeExpenses
    .filter((e) => {
      const q = search.toLowerCase();
      const matchSearch =
        e.title.toLowerCase().includes(q) ||
        (e.paidTo && e.paidTo.toLowerCase().includes(q)) ||
        (e.notes && e.notes.toLowerCase().includes(q));
      const matchCat = selectedCat === 'ALL' || e.category === selectedCat;
      return matchSearch && matchCat;
    })
    .sort(compareEntryDesc);

  return (
    <div className="space-y-6 pb-20 lg:pb-8">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl lg:text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
            <WalletCards className="w-6 h-6 text-emerald-800" />
            <span>Daily Factory Expenses / दैनिक खर्चे</span>
          </h2>
          <p className="text-xs lg:text-sm text-slate-500 mt-0.5">
            बिजली बिल, टेम्पो भाड़ा, मशीन मेंटेनेंस, चाय-नाश्ता व अन्य सामान्य खर्चों का हिसाब
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenAdd}
          className="w-full sm:w-auto px-4 py-3 rounded-2xl bg-emerald-700 hover:bg-emerald-800 active:scale-95 text-white font-bold text-xs lg:text-sm shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>+ Record Expense / नया खर्च जोड़ें</span>
        </button>
      </div>

      {/* Metrics */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase">Today's Expenses</div>
          <div className="text-lg font-black text-rose-700 mt-0.5">{formatINR(todayTotal)}</div>
          <div className="text-[10px] text-slate-400">आज का कुल खर्च</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase">This Month Total</div>
          <div className="text-lg font-black text-slate-900 mt-0.5">{formatINR(monthTotal)}</div>
          <div className="text-[10px] text-slate-400">चालू माह का कुल व्यय</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs col-span-2 md:col-span-1">
          <div className="text-[11px] font-bold text-slate-500 uppercase">Total Logged</div>
          <div className="text-lg font-black text-slate-900 mt-0.5">{formatINR(totalAllTime)}</div>
          <div className="text-[10px] text-slate-400">अब तक के कुल खर्चे ({activeExpenses.length} बिल)</div>
        </div>
      </div>

      {/* Search & Category Filter */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search expense description, paid to, notes... / विवरण से खोजें..."
            className="w-full pl-11 pr-4 py-2.5 rounded-2xl border border-slate-200 bg-white text-xs lg:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-xs"
          />
        </div>

        <select
          value={selectedCat}
          onChange={(e) => setSelectedCat(e.target.value)}
          className="px-3.5 py-2.5 rounded-2xl border border-slate-200 bg-white text-xs lg:text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-xs"
        >
          <option value="ALL">All Categories / सभी श्रेणियां</option>
          {Object.entries(EXPENSE_CATEGORIES).map(([k, v]) => (
            <option key={k} value={k}>
              {v.en} ({v.hi})
            </option>
          ))}
        </select>
      </div>

      {/* Expenses Table */}
      {filteredExpenses.length === 0 ? (
        <div className="bg-white rounded-3xl p-10 text-center border border-slate-200/80 shadow-xs space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
            <WalletCards className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-slate-700">No factory expenses logged yet</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            Keep track of operational overheads like electricity, machine parts, and transport to calculate true net profit.
          </p>
          <button
            type="button"
            onClick={handleOpenAdd}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-800 text-white font-bold text-xs shadow-xs hover:bg-emerald-900 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Expense</span>
          </button>
        </div>
      ) : (
        <div className="bg-white rounded-3xl border border-slate-200/80 overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[11px]">
                  <th className="py-3.5 px-4">Date / तारीख</th>
                  <th className="py-3.5 px-4">Expense Title / विवरण</th>
                  <th className="py-3.5 px-4">Category / वर्ग</th>
                  <th className="py-3.5 px-4">Paid To / माध्यम</th>
                  <th className="py-3.5 px-4 text-right">Amount (₹)</th>
                  <th className="py-3.5 px-4 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                {filteredExpenses.map((exp) => (
                  <tr key={exp.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-1.5 text-slate-700">
                        <Calendar className="w-3.5 h-3.5 text-emerald-700" />
                        <span className="font-semibold">{formatDate(exp.date)}</span>
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="font-bold text-slate-900">{exp.title}</div>
                      {exp.notes && (
                        <div className="text-[11px] text-slate-500 italic mt-0.5">{exp.notes}</div>
                      )}
                    </td>

                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
                        {EXPENSE_CATEGORIES[exp.category]?.en || exp.category}
                      </span>
                    </td>

                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="text-slate-800 font-semibold">{exp.paidTo || '-'}</div>
                      <div className="text-[10px] text-slate-400">{exp.paymentMode}</div>
                    </td>

                    <td className="py-3.5 px-4 text-right font-black text-rose-700 text-sm whitespace-nowrap">
                      {formatINR(exp.amount)}
                    </td>

                    <td className="py-3.5 px-4 text-center">
                      <button
                        type="button"
                        onClick={() => {
                          const reason = window.prompt(`Reverse expense "${exp.title}"? Enter a reason. The original record will be retained.`, 'Incorrect expense entry');
                          if (reason?.trim()) {
                            void deleteExpense(exp.id, reason.trim()).catch((error) => alert(error?.message || 'Expense could not be reversed.'));
                          }
                        }}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                        title="Reverse expense"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add Expense Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity"
            onClick={() => !submitting && setShowAddModal(false)}
          />

          <div className="relative bg-white rounded-3xl max-w-md w-full shadow-2xl p-6 border border-slate-100 z-10 animate-in zoom-in-95 duration-150">
            <h3 className="font-extrabold text-lg text-slate-900 mb-1">
              Record Factory Expense / खर्च दर्ज करें
            </h3>
            <p className="text-xs text-slate-500 mb-4">दैनिक बिजली, भाड़ा, चाय व रखरखाव खर्च भरें</p>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Expense Title / खर्च का नाम *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Factory Electricity Bill / Tempo Freight"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs lg:text-sm font-semibold focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Category / श्रेणी
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as Expense['category'])}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold focus:ring-2 focus:ring-emerald-500 focus:outline-none bg-white"
                  >
                    {Object.entries(EXPENSE_CATEGORIES).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.en}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Date / तारीख
                  </label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Amount / राशि (₹) *
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value === '' ? '' : Number(e.target.value))}
                    placeholder="₹ 500"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-base font-extrabold focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Payment Mode
                  </label>
                  <select
                    value={paymentMode}
                    onChange={(e) => setPaymentMode(e.target.value as Expense['paymentMode'])}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold focus:ring-2 focus:ring-emerald-500 focus:outline-none bg-white"
                  >
                    <option value="UPI">UPI / GPay / PhonePe</option>
                    <option value="CASH">Cash / नकद</option>
                    <option value="BANK_TRANSFER">Bank Transfer / Cheque</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Paid To / किसे दिया
                </label>
                <input
                  type="text"
                  value={paidTo}
                  onChange={(e) => setPaidTo(e.target.value)}
                  placeholder="e.g. Raju Tempo Driver / Power Corp"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Notes / विशेष विवरण
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional notes"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="flex-1 py-3 rounded-xl border border-slate-300 text-slate-700 font-bold text-xs hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-md transition-all cursor-pointer disabled:opacity-50"
                >
                  {submitting ? 'Saving...' : 'Save Expense / खर्च दर्ज करें'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
