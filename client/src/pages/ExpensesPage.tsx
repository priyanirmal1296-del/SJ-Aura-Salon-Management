import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Wallet,
  Plus,
  Pencil,
  Trash2,
  Calendar,
  Search,
  X,
} from 'lucide-react';
import type { ExpenseRecord } from '../types';
import { apiFetch } from '../lib/api';
import {
  formatIndianDate,
  formatINR,
  formatMonthLabel,
  getLocalCurrentMonth,
  getLocalTodayISO,
} from '../lib/format';
import { ConfirmDialog } from '../components/ConfirmDialog';

interface ExpensesPageProps {
  refreshKey: number;
  onExpenseChanged: () => void;
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}

const EXPENSE_CATEGORIES = [
  'Beauty products',
  'Salon supplies',
  'Electricity',
  'Staff payments',
  'Other expenses',
];

export function ExpensesPage({
  refreshKey,
  onExpenseChanged,
  notify,
}: ExpensesPageProps) {
  const [selectedDate, setSelectedDate] = useState(getLocalTodayISO());
  const [selectedMonth, setSelectedMonth] = useState(getLocalCurrentMonth());
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [search, setSearch] = useState('');

  const [dailyTotal, setDailyTotal] = useState(0);
  const [monthlyTotal, setMonthlyTotal] = useState(0);
  const [dailyExpenses, setDailyExpenses] = useState<ExpenseRecord[]>([]);
  const [monthlyExpenses, setMonthlyExpenses] = useState<ExpenseRecord[]>([]);
  const [byCategory, setByCategory] = useState<{ category: string; total: number; count: number }[]>([]);
  const [loading, setLoading] = useState(true);

  // Add/Edit Expense form
  const [editingExpense, setEditingExpense] = useState<ExpenseRecord | null>(null);
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [expenseDate, setExpenseDate] = useState(getLocalTodayISO());
  const [category, setCategory] = useState('Beauty products');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState<ExpenseRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadExpenses = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        date: selectedDate,
        month: selectedMonth,
        category: categoryFilter,
      });
      if (search.trim()) params.set('search', search.trim());

      const res = await apiFetch<{
        dailyTotal: number;
        monthlyTotal: number;
        dailyExpenses: ExpenseRecord[];
        monthlyExpenses: ExpenseRecord[];
        byCategory: { category: string; total: number; count: number }[];
      }>(`/api/expenses?${params.toString()}`);

      setDailyTotal(res.dailyTotal);
      setMonthlyTotal(res.monthlyTotal);
      setDailyExpenses(res.dailyExpenses);
      setMonthlyExpenses(res.monthlyExpenses);
      setByCategory(res.byCategory);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to load expenses.');
    } finally {
      setLoading(false);
    }
  }, [selectedDate, selectedMonth, categoryFilter, search, notify]);

  useEffect(() => {
    loadExpenses();
  }, [loadExpenses, refreshKey]);

  const resetForm = () => {
    setEditingExpense(null);
    setTitle('');
    setAmount('');
    setExpenseDate(selectedDate);
    setCategory('Beauty products');
    setDescription('');
  };

  const handleEditClick = (exp: ExpenseRecord) => {
    setEditingExpense(exp);
    setTitle(exp.title);
    setAmount(String(exp.amount));
    setExpenseDate(exp.expense_date);
    setCategory(exp.category);
    setDescription(exp.description || '');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const numAmt = Number(amount);
    if (!title.trim() || !Number.isFinite(numAmt) || numAmt <= 0) {
      notify('error', 'Please enter a valid expense title and amount greater than ₹0.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        amount: numAmt,
        expenseDate,
        category,
        description: description.trim(),
      };

      if (editingExpense) {
        await apiFetch(`/api/expenses/${editingExpense.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        notify('success', 'Expense updated successfully.');
      } else {
        await apiFetch('/api/expenses', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        notify('success', 'Expense recorded successfully.');
      }
      resetForm();
      onExpenseChanged();
      loadExpenses();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to save expense.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/expenses/${deleteTarget.id}`, { method: 'DELETE' });
      notify('success', `Expense "${deleteTarget.title}" deleted.`);
      setDeleteTarget(null);
      onExpenseChanged();
      loadExpenses();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to delete expense.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Add / Edit Expense Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-3xl border border-[#EDE0BD]/80 p-5 sm:p-6 shadow-sm space-y-4"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#F8E8EE] text-[#B95D7C] flex items-center justify-center">
              <Wallet className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-display text-2xl font-bold text-[#2C2225]">
                {editingExpense ? 'Edit Expense Entry' : 'Add Salon Expense'}
              </h3>
              <p className="text-xs text-[#6E5D62]">
                Log daily purchases, beauty products, electricity bills, or staff payouts
              </p>
            </div>
          </div>
          {editingExpense && (
            <button
              type="button"
              onClick={resetForm}
              className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#FAF5EE] text-xs font-semibold text-[#5E4D52] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Cancel Edit</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#5E4D52] mb-1.5">
              Expense Title <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Shampoo & Facial Kits"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#EDE0BD] bg-[#FDFBF7] text-sm focus:outline-none focus:ring-2 focus:ring-[#E5B2C3] focus:bg-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#5E4D52] mb-1.5">
              Amount (₹) <span className="text-rose-500">*</span>
            </label>
            <input
              type="number"
              required
              min="1"
              step="1"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#EDE0BD] bg-[#FDFBF7] text-sm font-semibold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#E5B2C3] focus:bg-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#5E4D52] mb-1.5">
              Date <span className="text-[#B0883D]">({formatIndianDate(expenseDate)})</span>
            </label>
            <input
              type="date"
              required
              value={expenseDate}
              onChange={(e) => setExpenseDate(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#EDE0BD] bg-[#FDFBF7] text-sm focus:outline-none focus:ring-2 focus:ring-[#E5B2C3] focus:bg-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#5E4D52] mb-1.5">
              Category
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#EDE0BD] bg-[#FDFBF7] text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#E5B2C3]"
            >
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Description / vendor notes (optional)"
            className="flex-1 px-3.5 py-2.5 rounded-xl border border-[#EDE0BD] bg-[#FDFBF7] text-sm focus:outline-none focus:ring-2 focus:ring-[#E5B2C3] focus:bg-white"
          />
          <button
            type="submit"
            disabled={saving}
            className="flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#B95D7C] to-[#C9A45C] text-white text-sm font-semibold shadow-sm hover:opacity-95 cursor-pointer disabled:opacity-60"
          >
            <Plus className="w-4 h-4" />
            <span>{saving ? 'Saving...' : editingExpense ? 'Update Expense' : 'Save Expense'}</span>
          </button>
        </div>
      </form>

      {/* Separate Daily & Monthly Summary Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Daily Expenses Section */}
        <div className="bg-white rounded-3xl border border-[#EDE0BD]/80 p-5 sm:p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[11px] uppercase tracking-wider font-semibold text-[#B0883D]">
                Daily Expenses
              </p>
              <h3 className="font-display text-2xl font-bold text-[#2C2225]">
                {formatIndianDate(selectedDate)} — {formatINR(dailyTotal)}
              </h3>
            </div>
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#FDFBF7] border border-[#EDE0BD]">
              <Calendar className="w-3.5 h-3.5 text-[#B0883D]" />
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
                className="text-xs bg-transparent focus:outline-none"
              />
            </div>
          </div>

          {loading ? (
            <p className="text-xs text-[#6E5D62]">Loading daily expenses...</p>
          ) : dailyExpenses.length === 0 ? (
            <p className="text-xs text-[#6E5D62] py-6 text-center bg-[#FDFBF7] rounded-2xl border border-dashed border-[#EDE0BD]">
              No expenses recorded on {formatIndianDate(selectedDate)}.
            </p>
          ) : (
            <div className="space-y-2.5">
              {dailyExpenses.map((exp) => (
                <div
                  key={exp.id}
                  className="flex items-start justify-between gap-3 p-3.5 rounded-2xl bg-[#FDFBF7] border border-[#EDE0BD]/70"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-sm text-[#2C2225]">{exp.title}</p>
                    <p className="text-xs text-[#8C767D]">
                      {exp.category}
                      {exp.description ? ` • ${exp.description}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-bold text-rose-700 text-sm tabular-nums">
                      {formatINR(exp.amount)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleEditClick(exp)}
                      className="p-1.5 rounded-lg text-[#9C4362] hover:bg-[#F8E8EE] cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(exp)}
                      className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Monthly Expenses Summary by Category */}
        <div className="bg-gradient-to-br from-white via-[#FDFBF7] to-[#F8F1DE] rounded-3xl border border-[#DFC78B] p-5 sm:p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[11px] uppercase tracking-wider font-semibold text-[#B0883D]">
                Monthly Expenses
              </p>
              <h3 className="font-display text-2xl font-bold text-[#2C2225]">
                {formatMonthLabel(selectedMonth)} — {formatINR(monthlyTotal)}
              </h3>
            </div>
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => e.target.value && setSelectedMonth(e.target.value)}
              className="px-3 py-1.5 rounded-xl bg-white border border-[#DFC78B] text-xs font-medium"
            />
          </div>

          {byCategory.length === 0 ? (
            <p className="text-xs text-[#6E5D62] py-6 text-center bg-white/70 rounded-2xl border border-dashed border-[#DFC78B]">
              No expenses recorded in {formatMonthLabel(selectedMonth)}.
            </p>
          ) : (
            <div className="space-y-3">
              {byCategory.map((cat) => {
                const pct = monthlyTotal > 0 ? Math.round((cat.total / monthlyTotal) * 100) : 0;
                return (
                  <div key={cat.category} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#2C2225]">
                        {cat.category}{' '}
                        <span className="text-[#8C767D] font-normal">({cat.count})</span>
                      </span>
                      <span className="font-bold text-[#2C2225] tabular-nums">
                        {formatINR(cat.total)} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-white border border-[#EDE0BD] overflow-hidden">
                      <div
                        style={{ width: `${pct}%` }}
                        className="h-full bg-gradient-to-r from-[#D1849E] to-[#C9A45C] rounded-full"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Monthly Expenses Ledger Table */}
      <div className="bg-white rounded-3xl border border-[#EDE0BD]/80 shadow-sm overflow-hidden">
        <div className="p-5 border-b border-[#EDE0BD]/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-2xl font-bold text-[#2C2225]">
              Monthly Expense Register — {formatMonthLabel(selectedMonth)}
            </h3>
            <p className="text-xs text-[#6E5D62]">
              Showing {monthlyExpenses.length} expense entr{monthlyExpenses.length === 1 ? 'y' : 'ies'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-[#9E888E] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search expenses..."
                className="pl-9 pr-3 py-2 rounded-xl border border-[#EDE0BD] bg-[#FDFBF7] text-xs"
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-[#EDE0BD] bg-[#FDFBF7] text-xs font-medium"
            >
              <option value="All">All Categories</option>
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        {monthlyExpenses.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#6E5D62]">
            No expenses found for {formatMonthLabel(selectedMonth)}.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#FAF5EE] text-[#5E4D52] text-[11px] uppercase tracking-wider">
                <tr>
                  <th className="text-left px-5 py-3 font-semibold">Date</th>
                  <th className="text-left px-4 py-3 font-semibold">Title</th>
                  <th className="text-left px-4 py-3 font-semibold">Category</th>
                  <th className="text-left px-4 py-3 font-semibold">Description</th>
                  <th className="text-right px-4 py-3 font-semibold">Amount</th>
                  <th className="text-center px-5 py-3 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDE0BD]/60">
                {monthlyExpenses.map((exp) => (
                  <tr key={exp.id} className="hover:bg-[#FDFBF7]">
                    <td className="px-5 py-3 text-xs font-medium text-[#5E4D52] whitespace-nowrap">
                      {formatIndianDate(exp.expense_date)}
                    </td>
                    <td className="px-4 py-3 font-semibold text-[#2C2225]">{exp.title}</td>
                    <td className="px-4 py-3">
                      <span className="px-2.5 py-0.5 rounded-full bg-[#FDF5F7] border border-[#F2D4DE] text-xs text-[#9C4362]">
                        {exp.category}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#6E5D62]">
                      {exp.description || '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-rose-700 tabular-nums whitespace-nowrap">
                      {formatINR(exp.amount)}
                    </td>
                    <td className="px-5 py-3 text-center whitespace-nowrap">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleEditClick(exp)}
                          className="p-2 rounded-xl text-[#9C4362] hover:bg-[#F8E8EE] cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(exp)}
                          className="p-2 rounded-xl text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Expense?"
        message={
          deleteTarget
            ? `Delete "${deleteTarget.title}" (${formatINR(deleteTarget.amount)} on ${formatIndianDate(deleteTarget.expense_date)})?`
            : ''
        }
        confirmLabel="Delete Expense"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
