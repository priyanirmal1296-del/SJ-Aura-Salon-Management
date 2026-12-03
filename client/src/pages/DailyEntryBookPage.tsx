import { useCallback, useEffect, useState } from 'react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Search,
  UserPlus,
  Eye,
  Pencil,
  Trash2,
  Printer,
  Filter,
} from 'lucide-react';
import type {
  DailySummaryMetrics,
  ExpenseRecord,
  SalonSettings,
  VisitRecord,
} from '../types';
import { apiFetch } from '../lib/api';
import {
  formatIndianDate,
  formatINR,
  formatTime12h,
  getLocalTodayISO,
  shiftDateISO,
} from '../lib/format';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { DailyClosingReportModal } from '../components/DailyClosingReportModal';

interface DailyEntryBookPageProps {
  selectedDate: string;
  onDateChange: (date: string) => void;
  refreshKey: number;
  settings: SalonSettings | null;
  onAddCustomerForDate: (date: string) => void;
  onViewVisit: (visit: VisitRecord) => void;
  onEditVisit: (visit: VisitRecord) => void;
  onVisitDeleted: () => void;
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}

const EMPTY_SUMMARY: DailySummaryMetrics = {
  totalCustomers: 0,
  totalGrossSales: 0,
  totalDiscounts: 0,
  totalSales: 0,
  totalCashReceived: 0,
  totalUpiReceived: 0,
  totalCardReceived: 0,
  totalAmountReceived: 0,
  totalPending: 0,
  totalExpenses: 0,
  netProfit: 0,
};

export function DailyEntryBookPage({
  selectedDate,
  onDateChange,
  refreshKey,
  settings,
  onAddCustomerForDate,
  onViewVisit,
  onEditVisit,
  onVisitDeleted,
  notify,
}: DailyEntryBookPageProps) {
  const [search, setSearch] = useState('');
  const [methodFilter, setMethodFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [visits, setVisits] = useState<VisitRecord[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [summary, setSummary] = useState<DailySummaryMetrics>(EMPTY_SUMMARY);
  const [allVisitsForDate, setAllVisitsForDate] = useState<VisitRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [deleteTarget, setDeleteTarget] = useState<VisitRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [showPrintModal, setShowPrintModal] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ date: selectedDate });
      if (search.trim()) params.set('search', search.trim());
      if (methodFilter !== 'All') params.set('paymentMethod', methodFilter);
      if (statusFilter !== 'All') params.set('paymentStatus', statusFilter);

      const [filteredRes, summaryRes] = await Promise.all([
        apiFetch<{ visits: VisitRecord[] }>(`/api/visits?${params.toString()}`),
        apiFetch<{
          summary: DailySummaryMetrics;
          visits: VisitRecord[];
          expenses: ExpenseRecord[];
        }>(`/api/visits/summary?date=${selectedDate}`),
      ]);

      setVisits(filteredRes.visits);
      setSummary(summaryRes.summary);
      setAllVisitsForDate(summaryRes.visits);
      setExpenses(summaryRes.expenses);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to load daily entries.');
    } finally {
      setLoading(false);
    }
  }, [selectedDate, search, methodFilter, statusFilter, notify]);

  useEffect(() => {
    loadData();
  }, [loadData, refreshKey]);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/visits/${deleteTarget.id}`, { method: 'DELETE' });
      notify('success', `Entry #${deleteTarget.entry_number} (${deleteTarget.customer_name}) deleted.`);
      setDeleteTarget(null);
      onVisitDeleted();
      loadData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to delete entry.');
    } finally {
      setDeleting(false);
    }
  };

  const isToday = selectedDate === getLocalTodayISO();

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Top Controls: Date Picker, Search, Filters, Add Customer */}
      <div className="bg-white rounded-3xl border border-[#EDE0BD]/80 p-5 shadow-sm space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* Date Navigator */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onDateChange(shiftDateISO(selectedDate, -1))}
              className="p-2.5 rounded-xl bg-[#FAF5EE] hover:bg-[#F2E9DA] text-[#2C2225] transition-colors cursor-pointer"
              title="Previous day"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[#DFC78B] bg-[#FDFBF7]">
              <Calendar className="w-4 h-4 text-[#B0883D]" />
              <span className="text-sm font-bold text-[#2C2225]">
                {formatIndianDate(selectedDate)}
              </span>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => e.target.value && onDateChange(e.target.value)}
                className="text-xs text-[#6E5D62] bg-transparent focus:outline-none cursor-pointer"
                aria-label="Select entry book date"
              />
            </div>

            <button
              type="button"
              onClick={() => onDateChange(shiftDateISO(selectedDate, 1))}
              className="p-2.5 rounded-xl bg-[#FAF5EE] hover:bg-[#F2E9DA] text-[#2C2225] transition-colors cursor-pointer"
              title="Next day"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            {!isToday && (
              <button
                type="button"
                onClick={() => onDateChange(getLocalTodayISO())}
                className="px-3.5 py-2 rounded-xl bg-[#F8E8EE] text-[#9C4362] text-xs font-semibold hover:bg-[#F2D4DE] cursor-pointer"
              >
                Jump to Today
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowPrintModal(true)}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FAF5EE] border border-[#DFC78B] text-xs sm:text-sm font-semibold text-[#2C2225] hover:bg-[#F8F1DE] transition-colors cursor-pointer"
            >
              <Printer className="w-4 h-4 text-[#B0883D]" />
              <span>Print Daily Report</span>
            </button>

            <button
              type="button"
              onClick={() => onAddCustomerForDate(selectedDate)}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#B95D7C] to-[#C9A45C] text-white text-xs sm:text-sm font-semibold shadow-sm hover:opacity-95 transition-all cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>Add New Customer</span>
            </button>
          </div>
        </div>

        {/* Search & Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-2 border-t border-[#EDE0BD]/50">
          <div className="sm:col-span-6 relative">
            <Search className="w-4 h-4 text-[#9E888E] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by customer name, mobile, entry #, or service..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#EDE0BD] bg-[#FDFBF7] text-sm focus:outline-none focus:ring-2 focus:ring-[#E5B2C3] focus:bg-white"
            />
          </div>

          <div className="sm:col-span-3 flex items-center gap-2">
            <Filter className="w-4 h-4 text-[#B0883D] shrink-0" />
            <select
              value={methodFilter}
              onChange={(e) => setMethodFilter(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-[#EDE0BD] bg-[#FDFBF7] text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#E5B2C3]"
            >
              <option value="All">All Methods</option>
              <option value="Cash">Cash</option>
              <option value="UPI">UPI</option>
              <option value="Card">Card</option>
            </select>
          </div>

          <div className="sm:col-span-3">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-[#EDE0BD] bg-[#FDFBF7] text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#E5B2C3]"
            >
              <option value="All">All Payment Status</option>
              <option value="Paid">Paid</option>
              <option value="Partially Paid">Partially Paid</option>
              <option value="Unpaid">Unpaid</option>
            </select>
          </div>
        </div>
      </div>

      {/* Customer Entries Table */}
      <div className="bg-white rounded-3xl border border-[#EDE0BD]/80 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-[#EDE0BD]/60 flex items-center justify-between">
          <div>
            <h3 className="font-display text-2xl font-bold text-[#2C2225]">
              Daily Register — {formatIndianDate(selectedDate)}
            </h3>
            <p className="text-xs text-[#6E5D62]">
              Showing {visits.length} entr{visits.length === 1 ? 'y' : 'ies'}
            </p>
          </div>
        </div>

        {loading ? (
          <div className="p-10 text-center text-sm text-[#6E5D62]">Loading entries...</div>
        ) : visits.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <p className="text-sm text-[#5E4D52] font-medium">
              No customer entries found for {formatIndianDate(selectedDate)} with the current filters.
            </p>
            <button
              type="button"
              onClick={() => onAddCustomerForDate(selectedDate)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#F8E8EE] text-[#9C4362] text-xs font-semibold hover:bg-[#F2D4DE] cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>Add Entry for {formatIndianDate(selectedDate)}</span>
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#FAF5EE] text-[#5E4D52] text-[11px] uppercase tracking-wider">
                <tr>
                  <th className="text-left px-4 py-3 font-semibold">Entry #</th>
                  <th className="text-left px-4 py-3 font-semibold">Customer Name</th>
                  <th className="text-left px-4 py-3 font-semibold">Mobile</th>
                  <th className="text-left px-4 py-3 font-semibold">Services Taken</th>
                  <th className="text-right px-4 py-3 font-semibold">Total Bill</th>
                  <th className="text-right px-4 py-3 font-semibold">Received</th>
                  <th className="text-left px-4 py-3 font-semibold">Method</th>
                  <th className="text-right px-4 py-3 font-semibold">Pending</th>
                  <th className="text-left px-4 py-3 font-semibold">Time</th>
                  <th className="text-center px-4 py-3 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDE0BD]/60">
                {visits.map((v) => (
                  <tr key={v.id} className="hover:bg-[#FDFBF7] transition-colors">
                    <td className="px-4 py-3.5 font-bold text-[#B0883D] tabular-nums whitespace-nowrap">
                      #{v.entry_number}
                    </td>
                    <td className="px-4 py-3.5 font-semibold text-[#2C2225] whitespace-nowrap">
                      {v.customer_name}
                    </td>
                    <td className="px-4 py-3.5 text-[#5E4D52] tabular-nums whitespace-nowrap">
                      {v.customer_mobile || '—'}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex flex-wrap gap-1 max-w-[240px]">
                        {v.services.map((s, idx) => (
                          <span
                            key={idx}
                            className="px-2 py-0.5 rounded-full bg-[#FDF5F7] border border-[#F2D4DE] text-[11px] font-medium text-[#5E4D52]"
                          >
                            {s.service_name}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-right font-bold text-[#2C2225] tabular-nums whitespace-nowrap">
                      {formatINR(v.final_amount)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-semibold text-emerald-700 tabular-nums whitespace-nowrap">
                      {formatINR(v.amount_received)}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span className="px-2.5 py-0.5 rounded-lg bg-[#FAF5EE] border border-[#EDE0BD] text-xs font-medium text-[#5E4D52]">
                        {v.payment_method}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right font-bold tabular-nums whitespace-nowrap">
                      <span className={v.remaining_balance > 0 ? 'text-rose-700' : 'text-[#8C767D]'}>
                        {formatINR(v.remaining_balance)}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#5E4D52] whitespace-nowrap">
                      {formatTime12h(v.visit_time)}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          type="button"
                          onClick={() => onViewVisit(v)}
                          className="p-2 rounded-xl text-[#B0883D] hover:bg-[#F8F1DE] transition-colors cursor-pointer"
                          title="View Details & Collect Payment"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditVisit(v)}
                          className="p-2 rounded-xl text-[#9C4362] hover:bg-[#F8E8EE] transition-colors cursor-pointer"
                          title="Edit Entry"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(v)}
                          className="p-2 rounded-xl text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                          title="Delete Entry"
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

      {/* Section 5: Daily Closing Report / Daily Summary */}
      <div className="bg-gradient-to-br from-white via-[#FDFBF7] to-[#FDF5F7] rounded-3xl border border-[#DFC78B] p-6 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-[11px] uppercase tracking-[0.16em] text-[#B0883D] font-semibold">
              End-of-Day Reconciliation
            </p>
            <h3 className="font-display text-2xl sm:text-3xl font-bold text-[#2C2225]">
              Daily Closing Report ({formatIndianDate(selectedDate)})
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setShowPrintModal(true)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#B95D7C] to-[#C9A45C] text-white text-xs sm:text-sm font-semibold shadow-sm hover:opacity-95 cursor-pointer self-start"
          >
            <Printer className="w-4 h-4" />
            <span>Print Daily Report</span>
          </button>
        </div>

        {/* Attractive Summary Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <div className="rounded-2xl bg-white border border-[#EDE0BD] p-4">
            <p className="text-[11px] font-semibold text-[#6E5D62]">Customers</p>
            <p className="font-display text-2xl font-bold text-[#2C2225] mt-1 tabular-nums">
              {summary.totalCustomers}
            </p>
          </div>
          <div className="rounded-2xl bg-white border border-[#EDE0BD] p-4">
            <p className="text-[11px] font-semibold text-[#6E5D62]">Total Service Sales</p>
            <p className="font-display text-2xl font-bold text-[#2C2225] mt-1 tabular-nums">
              {formatINR(summary.totalSales)}
            </p>
          </div>
          <div className="rounded-2xl bg-white border border-emerald-200 p-4">
            <p className="text-[11px] font-semibold text-emerald-800">Amount Received</p>
            <p className="font-display text-2xl font-bold text-emerald-700 mt-1 tabular-nums">
              {formatINR(summary.totalAmountReceived)}
            </p>
          </div>
          <div className="rounded-2xl bg-white border border-rose-200 p-4">
            <p className="text-[11px] font-semibold text-rose-800">Pending Payments</p>
            <p className="font-display text-2xl font-bold text-rose-700 mt-1 tabular-nums">
              {formatINR(summary.totalPending)}
            </p>
          </div>
          <div className="col-span-2 sm:col-span-1 rounded-2xl bg-gradient-to-br from-[#F8E8EE] to-[#F8F1DE] border border-[#C9A45C] p-4">
            <p className="text-[11px] font-semibold text-[#8D6A29]">Net Profit</p>
            <p className="font-display text-2xl font-bold text-[#2C2225] mt-1 tabular-nums">
              {formatINR(summary.netProfit)}
            </p>
          </div>
        </div>

        {/* Clear Closing Calculation Table */}
        <div className="bg-white rounded-2xl border border-[#EDE0BD] overflow-hidden">
          <table className="w-full text-sm">
            <tbody className="divide-y divide-[#EDE0BD]/60">
              <tr>
                <td className="px-4 py-2.5 text-[#5E4D52]">Total Number of Customers</td>
                <td className="px-4 py-2.5 text-right font-bold text-[#2C2225] tabular-nums">
                  {summary.totalCustomers}
                </td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 text-[#5E4D52]">
                  Total Service Sales <span className="text-xs text-[#8C767D]">(Sum of final customer bills)</span>
                </td>
                <td className="px-4 py-2.5 text-right font-bold text-[#2C2225] tabular-nums">
                  {formatINR(summary.totalSales)}
                </td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 text-[#5E4D52]">Total Discounts Given</td>
                <td className="px-4 py-2.5 text-right font-semibold text-rose-700 tabular-nums">
                  {formatINR(summary.totalDiscounts)}
                </td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 text-[#5E4D52]">Total Cash Collected</td>
                <td className="px-4 py-2.5 text-right font-semibold text-[#2C2225] tabular-nums">
                  {formatINR(summary.totalCashReceived)}
                </td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 text-[#5E4D52]">Total UPI Collected</td>
                <td className="px-4 py-2.5 text-right font-semibold text-[#2C2225] tabular-nums">
                  {formatINR(summary.totalUpiReceived)}
                </td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 text-[#5E4D52]">Total Card Collected</td>
                <td className="px-4 py-2.5 text-right font-semibold text-[#2C2225] tabular-nums">
                  {formatINR(summary.totalCardReceived)}
                </td>
              </tr>
              <tr className="bg-emerald-50/40">
                <td className="px-4 py-2.5 font-semibold text-emerald-900">
                  Total Amount Received <span className="text-xs font-normal">(Unpaid excluded)</span>
                </td>
                <td className="px-4 py-2.5 text-right font-bold text-emerald-700 tabular-nums">
                  {formatINR(summary.totalAmountReceived)}
                </td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 text-rose-700 font-medium">Total Pending Payments</td>
                <td className="px-4 py-2.5 text-right font-bold text-rose-700 tabular-nums">
                  {formatINR(summary.totalPending)}
                </td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 text-[#5E4D52]">Total Expenses</td>
                <td className="px-4 py-2.5 text-right font-semibold text-rose-700 tabular-nums">
                  -{formatINR(summary.totalExpenses)}
                </td>
              </tr>
              <tr className="bg-[#FAF5EE]">
                <td className="px-4 py-3 font-bold text-[#2C2225]">
                  Net Profit <span className="text-xs font-normal text-[#6E5D62]">(Total Amount Received − Total Expenses)</span>
                </td>
                <td className="px-4 py-3 text-right font-display text-2xl font-bold text-[#2C2225] tabular-nums">
                  {formatINR(summary.netProfit)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Customer Entry?"
        message={
          deleteTarget
            ? `Are you sure you want to permanently delete Entry #${deleteTarget.entry_number} for ${deleteTarget.customer_name} (${formatINR(deleteTarget.final_amount)})? Daily totals will update automatically.`
            : ''
        }
        confirmLabel="Delete Entry"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      {/* Printable Closing Report Modal */}
      <DailyClosingReportModal
        open={showPrintModal}
        date={selectedDate}
        summary={summary}
        visits={allVisitsForDate}
        expenses={expenses}
        settings={settings}
        onClose={() => setShowPrintModal(false)}
      />
    </div>
  );
}
