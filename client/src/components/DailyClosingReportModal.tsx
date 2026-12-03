import { Printer, X, Sparkles } from 'lucide-react';
import type {
  DailySummaryMetrics,
  ExpenseRecord,
  SalonSettings,
  VisitRecord,
} from '../types';
import { formatIndianDate, formatINR, formatTime12h } from '../lib/format';

interface DailyClosingReportModalProps {
  open: boolean;
  date: string;
  summary: DailySummaryMetrics;
  visits: VisitRecord[];
  expenses: ExpenseRecord[];
  settings: SalonSettings | null;
  onClose: () => void;
}

export function DailyClosingReportModal({
  open,
  date,
  summary,
  visits,
  expenses,
  settings,
  onClose,
}: DailyClosingReportModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-[2px] p-4 overflow-y-auto print:static print:bg-white print:p-0">
      <div className="animate-fade-up bg-white rounded-3xl border border-[#DFC78B] shadow-2xl max-w-4xl w-full overflow-hidden my-auto print:shadow-none print:border-0 print:max-w-none print:rounded-none">
        {/* Top Action Bar (Hidden in Print) */}
        <div className="no-print px-6 py-4 bg-[#FAF5EE] border-b border-[#EDE0BD] flex items-center justify-between">
          <div>
            <h3 className="font-display text-2xl font-bold text-[#2C2225]">
              Daily Closing Report Preview
            </h3>
            <p className="text-xs text-[#6E5D62]">
              Ready for A4 printing or saving as PDF for {formatIndianDate(date)}
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => window.print()}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-[#B95D7C] to-[#C9A45C] text-white text-xs font-semibold shadow-sm cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Print / Save as PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-[#6E5D62] hover:bg-[#F8E8EE] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable Body */}
        <div className="p-6 sm:p-8 space-y-6 max-h-[82vh] overflow-y-auto print:max-h-none print:overflow-visible print:p-2">
          {/* Salon Header */}
          <div className="text-center border-b-2 border-[#DFC78B] pb-4">
            <div className="inline-flex items-center gap-2 text-[#B0883D] mb-1">
              <Sparkles className="w-4 h-4" />
              <span className="text-xs uppercase tracking-[0.2em] font-semibold">
                Daily Closing Register
              </span>
            </div>
            <h1 className="font-display text-4xl font-bold text-[#2C2225]">
              {settings?.salon_name || 'SJ Aura'}
            </h1>
            <p className="text-xs tracking-[0.14em] uppercase text-[#B0883D] font-semibold">
              {settings?.tagline || 'Beauty, Elegance & Care'}
            </p>
            {(settings?.address || settings?.phone) && (
              <p className="text-xs text-[#6E5D62] mt-1">
                {[settings.address, settings.phone].filter(Boolean).join(' • ')}
              </p>
            )}
            <p className="mt-2 inline-block px-4 py-1 rounded-full bg-[#FDF5F7] border border-[#E5B2C3] text-xs font-semibold text-[#2C2225]">
              Date: {formatIndianDate(date)}
            </p>
          </div>

          {/* Summary Financial Table */}
          <div className="print-break-inside-avoid">
            <h4 className="font-display text-xl font-bold text-[#2C2225] mb-3">
              Financial Closing Summary
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-4">
              <div className="p-3.5 rounded-2xl bg-[#FDFBF7] border border-[#EDE0BD]">
                <p className="text-[11px] text-[#6E5D62] font-semibold uppercase">Total Customers</p>
                <p className="text-xl font-bold text-[#2C2225] mt-1 tabular-nums">
                  {summary.totalCustomers}
                </p>
              </div>
              <div className="p-3.5 rounded-2xl bg-[#FDFBF7] border border-[#EDE0BD]">
                <p className="text-[11px] text-[#6E5D62] font-semibold uppercase">Total Sales (Bills)</p>
                <p className="text-xl font-bold text-[#2C2225] mt-1 tabular-nums">
                  {formatINR(summary.totalSales)}
                </p>
              </div>
              <div className="p-3.5 rounded-2xl bg-[#FDF5F7] border border-[#E5B2C3]">
                <p className="text-[11px] text-[#9C4362] font-semibold uppercase">Net Profit</p>
                <p className="text-xl font-bold text-[#2C2225] mt-1 tabular-nums">
                  {formatINR(summary.netProfit)}
                </p>
              </div>
            </div>

            <table className="w-full text-sm border border-[#EDE0BD] rounded-xl overflow-hidden">
              <tbody className="divide-y divide-[#EDE0BD]">
                <tr className="bg-[#FAF5EE]/60">
                  <td className="px-4 py-2 font-medium text-[#5E4D52]">Total Service Sales (Final Bills)</td>
                  <td className="px-4 py-2 text-right font-bold tabular-nums">{formatINR(summary.totalSales)}</td>
                </tr>
                <tr>
                  <td className="px-4 py-2 font-medium text-[#5E4D52]">Total Discounts Given</td>
                  <td className="px-4 py-2 text-right font-semibold text-rose-700 tabular-nums">
                    {formatINR(summary.totalDiscounts)}
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-2 font-medium text-[#5E4D52]">Cash Collected</td>
                  <td className="px-4 py-2 text-right font-semibold tabular-nums">
                    {formatINR(summary.totalCashReceived)}
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-2 font-medium text-[#5E4D52]">UPI Collected</td>
                  <td className="px-4 py-2 text-right font-semibold tabular-nums">
                    {formatINR(summary.totalUpiReceived)}
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-2 font-medium text-[#5E4D52]">Card Collected</td>
                  <td className="px-4 py-2 text-right font-semibold tabular-nums">
                    {formatINR(summary.totalCardReceived)}
                  </td>
                </tr>
                <tr className="bg-emerald-50/50">
                  <td className="px-4 py-2 font-bold text-emerald-900">
                    Total Amount Received (Excludes Unpaid)
                  </td>
                  <td className="px-4 py-2 text-right font-bold text-emerald-800 tabular-nums">
                    {formatINR(summary.totalAmountReceived)}
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-2 font-medium text-rose-700">Total Pending Payments</td>
                  <td className="px-4 py-2 text-right font-bold text-rose-700 tabular-nums">
                    {formatINR(summary.totalPending)}
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-2 font-medium text-[#5E4D52]">Less: Today&apos;s Expenses</td>
                  <td className="px-4 py-2 text-right font-semibold text-rose-700 tabular-nums">
                    -{formatINR(summary.totalExpenses)}
                  </td>
                </tr>
                <tr className="bg-[#F8F1DE]/70">
                  <td className="px-4 py-2.5 font-bold text-[#2C2225]">
                    Net Profit (Amount Received − Expenses)
                  </td>
                  <td className="px-4 py-2.5 text-right font-bold text-base text-[#2C2225] tabular-nums">
                    {formatINR(summary.netProfit)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Customer Entries Breakdown */}
          <div>
            <h4 className="font-display text-xl font-bold text-[#2C2225] mb-2">
              Customer Entries ({visits.length})
            </h4>
            {visits.length === 0 ? (
              <p className="text-xs text-[#6E5D62] italic">No customer entries recorded on this date.</p>
            ) : (
              <table className="w-full text-xs border border-[#EDE0BD]">
                <thead className="bg-[#FAF5EE] text-[#5E4D52]">
                  <tr>
                    <th className="text-left px-3 py-2">#</th>
                    <th className="text-left px-3 py-2">Customer</th>
                    <th className="text-left px-3 py-2">Services</th>
                    <th className="text-left px-3 py-2">Time</th>
                    <th className="text-left px-3 py-2">Method</th>
                    <th className="text-right px-3 py-2">Bill</th>
                    <th className="text-right px-3 py-2">Received</th>
                    <th className="text-right px-3 py-2">Pending</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDE0BD]">
                  {visits.map((v) => (
                    <tr key={v.id}>
                      <td className="px-3 py-2 tabular-nums">#{v.entry_number}</td>
                      <td className="px-3 py-2 font-semibold">{v.customer_name}</td>
                      <td className="px-3 py-2">{v.services.map((s) => s.service_name).join(', ')}</td>
                      <td className="px-3 py-2">{formatTime12h(v.visit_time)}</td>
                      <td className="px-3 py-2">{v.payment_method}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{formatINR(v.final_amount)}</td>
                      <td className="px-3 py-2 text-right tabular-nums text-emerald-700 font-semibold">
                        {formatINR(v.amount_received)}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-rose-700">
                        {formatINR(v.remaining_balance)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {/* Expenses Breakdown */}
          {expenses.length > 0 && (
            <div className="print-break-inside-avoid">
              <h4 className="font-display text-xl font-bold text-[#2C2225] mb-2">
                Daily Expenses ({expenses.length})
              </h4>
              <table className="w-full text-xs border border-[#EDE0BD]">
                <thead className="bg-[#FAF5EE] text-[#5E4D52]">
                  <tr>
                    <th className="text-left px-3 py-2">Title</th>
                    <th className="text-left px-3 py-2">Category</th>
                    <th className="text-right px-3 py-2">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDE0BD]">
                  {expenses.map((exp) => (
                    <tr key={exp.id}>
                      <td className="px-3 py-2 font-medium">{exp.title}</td>
                      <td className="px-3 py-2">{exp.category}</td>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums">
                        {formatINR(exp.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
