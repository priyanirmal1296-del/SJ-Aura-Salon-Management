import {
  Users,
  IndianRupee,
  Banknote,
  Smartphone,
  CreditCard,
  Clock,
  Receipt,
  TrendingUp,
  UserPlus,
  BookOpen,
  Eye,
  ArrowRight,
  Sparkles,
} from 'lucide-react';
import type {
  DailySummaryMetrics,
  ExpenseRecord,
  NavSection,
  VisitRecord,
} from '../types';
import { formatIndianDate, formatINR, formatTime12h } from '../lib/format';

interface DashboardPageProps {
  date: string;
  summary: DailySummaryMetrics;
  visits: VisitRecord[];
  expenses: ExpenseRecord[];
  loading: boolean;
  onAddCustomer: () => void;
  onNavigate: (section: NavSection) => void;
  onViewVisit: (visit: VisitRecord) => void;
}

export function DashboardPage({
  date,
  summary,
  visits,
  expenses,
  loading,
  onAddCustomer,
  onNavigate,
  onViewVisit,
}: DashboardPageProps) {
  const kpis = [
    {
      label: "Today's Total Customers",
      value: String(summary.totalCustomers),
      sub: 'Salon visits recorded today',
      icon: Users,
      accent: 'from-[#F8E8EE] to-[#FDF5F7] border-[#E5B2C3]',
      iconBg: 'bg-white text-[#B95D7C]',
    },
    {
      label: "Today's Total Sales",
      value: formatINR(summary.totalSales),
      sub: `Gross ${formatINR(summary.totalGrossSales)} • Disc ${formatINR(summary.totalDiscounts)}`,
      icon: IndianRupee,
      accent: 'from-[#F8F1DE] to-[#FDFBF7] border-[#DFC78B]',
      iconBg: 'bg-white text-[#B0883D]',
    },
    {
      label: 'Total Cash Received',
      value: formatINR(summary.totalCashReceived),
      sub: 'Cash payments collected',
      icon: Banknote,
      accent: 'from-emerald-50/80 to-white border-emerald-200',
      iconBg: 'bg-white text-emerald-700',
    },
    {
      label: 'Total UPI Received',
      value: formatINR(summary.totalUpiReceived),
      sub: 'GPay, PhonePe & Paytm',
      icon: Smartphone,
      accent: 'from-sky-50/80 to-white border-sky-200',
      iconBg: 'bg-white text-sky-700',
    },
    {
      label: 'Total Card Payments',
      value: formatINR(summary.totalCardReceived),
      sub: 'Debit & credit card',
      icon: CreditCard,
      accent: 'from-violet-50/80 to-white border-violet-200',
      iconBg: 'bg-white text-violet-700',
    },
    {
      label: 'Total Pending Payments',
      value: formatINR(summary.totalPending),
      sub: 'Unpaid / balance due today',
      icon: Clock,
      accent: 'from-rose-50/90 to-white border-rose-200',
      iconBg: 'bg-white text-rose-600',
    },
    {
      label: "Today's Expenses",
      value: formatINR(summary.totalExpenses),
      sub: `${expenses.length} expense entr${expenses.length === 1 ? 'y' : 'ies'} today`,
      icon: Receipt,
      accent: 'from-amber-50/80 to-white border-amber-200',
      iconBg: 'bg-white text-amber-700',
    },
    {
      label: "Today's Net Profit",
      value: formatINR(summary.netProfit),
      sub: `Received ${formatINR(summary.totalAmountReceived)} − Exp`,
      icon: TrendingUp,
      accent:
        summary.netProfit >= 0
          ? 'from-[#F8E8EE] via-[#FDFBF7] to-[#F8F1DE] border-[#C9A45C]'
          : 'from-rose-100/70 to-white border-rose-300',
      iconBg: 'bg-white text-[#B0883D]',
    },
  ];

  const totalCollected = Math.max(1, summary.totalAmountReceived);
  const cashPct = Math.round((summary.totalCashReceived / totalCollected) * 100);
  const upiPct = Math.round((summary.totalUpiReceived / totalCollected) * 100);
  const cardPct = Math.max(0, 100 - cashPct - upiPct);

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Luxury Welcome Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#F8E8EE] via-[#FDFBF7] to-[#F8F1DE] border border-[#DFC78B]/80 p-6 sm:p-7 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/80 border border-[#DFC78B]/60 text-[11px] font-semibold text-[#B0883D] uppercase tracking-wider">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Daily Overview • {formatIndianDate(date)}</span>
            </div>
            <h3 className="font-display text-3xl sm:text-4xl font-bold text-[#2C2225] mt-2">
              Welcome to SJ Aura Register
            </h3>
            <p className="text-sm text-[#5E4D52] mt-1">
              Track every customer visit, service bill, payment collection, and daily profit in one place.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5 shrink-0">
            <button
              onClick={onAddCustomer}
              className="flex items-center gap-2 px-5 py-3 rounded-2xl bg-gradient-to-r from-[#B95D7C] to-[#C9A45C] text-white text-sm font-semibold shadow-md shadow-[#E5B2C3]/40 hover:opacity-95 transition-all cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>Add New Customer</span>
            </button>
            <button
              onClick={() => onNavigate('daily-book')}
              className="flex items-center gap-2 px-4 py-3 rounded-2xl bg-white border border-[#DFC78B] text-[#2C2225] text-sm font-semibold hover:bg-[#FAF5EE] transition-all cursor-pointer"
            >
              <BookOpen className="w-4 h-4 text-[#B0883D]" />
              <span>Daily Entry Book</span>
            </button>
          </div>
        </div>
      </div>

      {/* 8 Required KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className={`rounded-3xl border bg-gradient-to-br p-5 shadow-sm hover:shadow-md transition-all duration-200 ${kpi.accent}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#6E5D62]">{kpi.label}</p>
                  <p className="font-display text-3xl font-bold text-[#2C2225] mt-1.5 tabular-nums">
                    {loading ? '...' : kpi.value}
                  </p>
                </div>
                <div
                  className={`w-11 h-11 rounded-2xl border border-[#EDE0BD]/60 flex items-center justify-center shrink-0 shadow-xs ${kpi.iconBg}`}
                >
                  <Icon className="w-5 h-5" />
                </div>
              </div>
              <p className="mt-3 text-[11px] font-medium text-[#6E5D62] truncate">{kpi.sub}</p>
            </div>
          );
        })}
      </div>

      {/* Payment Collection Split + Today's Entries Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Recent Entries Today */}
        <div className="lg:col-span-8 bg-white rounded-3xl border border-[#EDE0BD]/80 p-5 sm:p-6 shadow-sm">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="font-display text-2xl font-bold text-[#2C2225]">
                Today&apos;s Customer Entries
              </h3>
              <p className="text-xs text-[#6E5D62]">
                {visits.length} customer{visits.length === 1 ? '' : 's'} served on {formatIndianDate(date)}
              </p>
            </div>
            <button
              onClick={() => onNavigate('daily-book')}
              className="flex items-center gap-1.5 text-xs font-semibold text-[#9C4362] hover:text-[#B95D7C] cursor-pointer"
            >
              <span>Open Full Entry Book</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {visits.length === 0 ? (
            <div className="rounded-2xl bg-[#FDFBF7] border border-dashed border-[#DFC78B] p-8 text-center">
              <p className="text-sm font-medium text-[#5E4D52]">
                No customer entries recorded for today yet.
              </p>
              <button
                onClick={onAddCustomer}
                className="mt-3 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#F8E8EE] text-[#9C4362] text-xs font-semibold hover:bg-[#F2D4DE] cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Add First Customer</span>
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[#EDE0BD] text-left text-[11px] uppercase tracking-wider text-[#6E5D62]">
                    <th className="pb-2.5 pr-3 font-semibold">#</th>
                    <th className="pb-2.5 pr-3 font-semibold">Customer</th>
                    <th className="pb-2.5 pr-3 font-semibold">Services</th>
                    <th className="pb-2.5 pr-3 font-semibold">Time</th>
                    <th className="pb-2.5 pr-3 font-semibold text-right">Bill</th>
                    <th className="pb-2.5 pr-3 font-semibold">Status</th>
                    <th className="pb-2.5 font-semibold text-right">View</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDE0BD]/50">
                  {visits.slice(0, 6).map((v) => (
                    <tr key={v.id} className="hover:bg-[#FDFBF7] transition-colors">
                      <td className="py-3 pr-3 text-xs font-semibold text-[#8C767D] tabular-nums">
                        #{v.entry_number}
                      </td>
                      <td className="py-3 pr-3">
                        <p className="font-semibold text-[#2C2225]">{v.customer_name}</p>
                        <p className="text-xs text-[#6E5D62] tabular-nums">{v.customer_mobile || '—'}</p>
                      </td>
                      <td className="py-3 pr-3">
                        <div className="flex flex-wrap gap-1 max-w-[230px]">
                          {v.services.slice(0, 3).map((s, idx) => (
                            <span
                              key={idx}
                              className="px-2 py-0.5 rounded-full bg-[#FAF5EE] border border-[#EDE0BD] text-[11px] text-[#5E4D52]"
                            >
                              {s.service_name}
                            </span>
                          ))}
                          {v.services.length > 3 && (
                            <span className="text-[11px] text-[#B0883D] font-medium">
                              +{v.services.length - 3} more
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 pr-3 text-xs text-[#5E4D52] whitespace-nowrap">
                        {formatTime12h(v.visit_time)}
                      </td>
                      <td className="py-3 pr-3 text-right font-bold text-[#2C2225] tabular-nums whitespace-nowrap">
                        {formatINR(v.final_amount)}
                      </td>
                      <td className="py-3 pr-3 whitespace-nowrap">
                        <span
                          className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                            v.payment_status === 'Paid'
                              ? 'bg-emerald-50 text-emerald-700'
                              : v.payment_status === 'Partially Paid'
                                ? 'bg-amber-50 text-amber-700'
                                : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {v.payment_status}
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        <button
                          onClick={() => onViewVisit(v)}
                          className="p-1.5 rounded-lg text-[#B0883D] hover:bg-[#F8F1DE] transition-colors cursor-pointer"
                          title="View Details"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Right Side: Collection Split & Today's Expenses */}
        <div className="lg:col-span-4 space-y-6">
          <div className="bg-white rounded-3xl border border-[#EDE0BD]/80 p-5 sm:p-6 shadow-sm">
            <h3 className="font-display text-xl font-bold text-[#2C2225]">
              Today&apos;s Collection Mix
            </h3>
            <p className="text-xs text-[#6E5D62] mt-0.5">
              Received total: <strong className="text-[#2C2225]">{formatINR(summary.totalAmountReceived)}</strong>
            </p>

            {/* Stacked Progress Bar */}
            <div className="mt-4 h-3 rounded-full bg-[#FAF5EE] overflow-hidden flex">
              {summary.totalAmountReceived > 0 && (
                <>
                  <div
                    style={{ width: `${cashPct}%` }}
                    className="bg-emerald-500 transition-all duration-300"
                    title={`Cash: ${formatINR(summary.totalCashReceived)}`}
                  />
                  <div
                    style={{ width: `${upiPct}%` }}
                    className="bg-sky-500 transition-all duration-300"
                    title={`UPI: ${formatINR(summary.totalUpiReceived)}`}
                  />
                  <div
                    style={{ width: `${cardPct}%` }}
                    className="bg-violet-500 transition-all duration-300"
                    title={`Card: ${formatINR(summary.totalCardReceived)}`}
                  />
                </>
              )}
            </div>

            <div className="mt-4 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-[#5E4D52]">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                  Cash
                </span>
                <span className="font-bold text-[#2C2225] tabular-nums">
                  {formatINR(summary.totalCashReceived)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-[#5E4D52]">
                  <span className="w-2.5 h-2.5 rounded-full bg-sky-500" />
                  UPI
                </span>
                <span className="font-bold text-[#2C2225] tabular-nums">
                  {formatINR(summary.totalUpiReceived)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-[#5E4D52]">
                  <span className="w-2.5 h-2.5 rounded-full bg-violet-500" />
                  Card
                </span>
                <span className="font-bold text-[#2C2225] tabular-nums">
                  {formatINR(summary.totalCardReceived)}
                </span>
              </div>
            </div>
          </div>

          {/* Today's Expenses Card */}
          <div className="bg-white rounded-3xl border border-[#EDE0BD]/80 p-5 sm:p-6 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-display text-xl font-bold text-[#2C2225]">
                Today&apos;s Expenses
              </h3>
              <button
                onClick={() => onNavigate('expenses')}
                className="text-xs font-semibold text-[#9C4362] hover:underline cursor-pointer"
              >
                Manage
              </button>
            </div>
            {expenses.length === 0 ? (
              <p className="text-xs text-[#6E5D62]">No expenses logged today.</p>
            ) : (
              <div className="space-y-2.5">
                {expenses.slice(0, 4).map((exp) => (
                  <div
                    key={exp.id}
                    className="flex items-center justify-between text-xs py-2 border-b border-[#EDE0BD]/50 last:border-0"
                  >
                    <div className="min-w-0 pr-2">
                      <p className="font-semibold text-[#2C2225] truncate">{exp.title}</p>
                      <p className="text-[11px] text-[#8C767D]">{exp.category}</p>
                    </div>
                    <span className="font-bold text-rose-700 tabular-nums shrink-0">
                      -{formatINR(exp.amount)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
