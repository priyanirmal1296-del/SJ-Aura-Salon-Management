import { useCallback, useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { Printer, Users, TrendingUp, IndianRupee, Receipt } from 'lucide-react';
import { apiFetch } from '../lib/api';
import {
  formatIndianDate,
  formatINR,
  formatMonthLabel,
  formatShortDate,
  getLocalCurrentMonth,
  getLocalTodayISO,
} from '../lib/format';
import type { DailySummaryMetrics } from '../types';

interface ReportsResponse {
  date: string;
  month: string;
  dailyReport: {
    date: string;
    summary: DailySummaryMetrics;
    trend14Days: {
      date: string;
      customers: number;
      totalSales: number;
      amountReceived: number;
      pending: number;
      expenses: number;
      netProfit: number;
    }[];
  };
  weeklyReport: {
    startDate: string;
    endDate: string;
    totalCustomers: number;
    totalSales: number;
    totalDiscounts: number;
    amountReceived: number;
    pending: number;
    expenses: number;
    netProfit: number;
    days: {
      date: string;
      customers: number;
      totalSales: number;
      amountReceived: number;
      expenses: number;
      netProfit: number;
    }[];
  };
  monthlyReport: {
    month: string;
    totalCustomers: number;
    totalSales: number;
    totalDiscounts: number;
    amountReceived: number;
    pending: number;
    cashReceived: number;
    upiReceived: number;
    cardReceived: number;
    expenses: number;
    netProfit: number;
    trend: {
      month: string;
      customers: number;
      totalSales: number;
      amountReceived: number;
      expenses: number;
      netProfit: number;
    }[];
  };
  customerStats: {
    totalUniqueCustomers: number;
    totalAllTimeVisits: number;
  };
  popularServices: {
    serviceName: string;
    count: number;
    revenue: number;
  }[];
  paymentBreakdown: {
    method: string;
    visits: number;
    amountReceived: number;
    totalBilled: number;
  }[];
  monthlyExpenses: {
    month: string;
    total: number;
    byCategory: {
      category: string;
      count: number;
      total: number;
    }[];
  };
  netIncomeReport: {
    month: string;
    revenueReceived: number;
    totalExpenses: number;
    netIncome: number;
    profitMarginPct: number;
  };
}

interface ReportsPageProps {
  refreshKey: number;
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}

const PIE_COLORS = ['#10B981', '#0EA5E9', '#8B5CF6', '#C9A45C'];

export function ReportsPage({ refreshKey, notify }: ReportsPageProps) {
  const [selectedDate, setSelectedDate] = useState(getLocalTodayISO());
  const [selectedMonth, setSelectedMonth] = useState(getLocalCurrentMonth());
  const [data, setData] = useState<ReportsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<ReportsResponse>(
        `/api/reports?date=${selectedDate}&month=${selectedMonth}`
      );
      setData(res);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to load reports.');
    } finally {
      setLoading(false);
    }
  }, [selectedDate, selectedMonth, notify]);

  useEffect(() => {
    loadReports();
  }, [loadReports, refreshKey]);

  if (loading && !data) {
    return (
      <div className="bg-white rounded-3xl border border-[#EDE0BD] p-12 text-center text-sm text-[#6E5D62]">
        Generating salon analytics &amp; reports...
      </div>
    );
  }

  if (!data) return null;

  const dailyChartData = data.dailyReport.trend14Days.map((d) => ({
    ...d,
    label: formatShortDate(d.date),
  }));

  const weeklyChartData = data.weeklyReport.days.map((d) => ({
    ...d,
    label: formatShortDate(d.date),
  }));

  const monthlyTrendData = data.monthlyReport.trend.map((m) => ({
    ...m,
    label: formatMonthLabel(m.month),
  }));

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Filter Bar */}
      <div className="no-print bg-white rounded-3xl border border-[#EDE0BD]/80 p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h3 className="font-display text-2xl font-bold text-[#2C2225]">
            SJ Aura Business Intelligence &amp; Reports
          </h3>
          <p className="text-xs text-[#6E5D62]">
            Daily, weekly, and monthly sales, popular services, payment modes, expenses, and net income
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#FDFBF7] border border-[#EDE0BD] text-xs">
            <span className="font-semibold text-[#5E4D52]">Day:</span>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
              className="bg-transparent focus:outline-none"
            />
          </div>
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#FDFBF7] border border-[#EDE0BD] text-xs">
            <span className="font-semibold text-[#5E4D52]">Month:</span>
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => e.target.value && setSelectedMonth(e.target.value)}
              className="bg-transparent focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-[#B95D7C] to-[#C9A45C] text-white text-xs font-semibold shadow-sm cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Print Report</span>
          </button>
        </div>
      </div>

      {/* Top Executive Summary Cards: Daily, Weekly, Monthly, Customers */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white rounded-3xl border border-[#EDE0BD] p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-[#6E5D62]">
              Daily Sales ({formatIndianDate(data.dailyReport.date)})
            </p>
            <IndianRupee className="w-4 h-4 text-[#B0883D]" />
          </div>
          <p className="font-display text-3xl font-bold text-[#2C2225] mt-1.5 tabular-nums">
            {formatINR(data.dailyReport.summary.totalSales)}
          </p>
          <p className="text-xs text-[#6E5D62] mt-2">
            Received {formatINR(data.dailyReport.summary.totalAmountReceived)} •{' '}
            {data.dailyReport.summary.totalCustomers} customers
          </p>
        </div>

        <div className="bg-white rounded-3xl border border-[#EDE0BD] p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-[#6E5D62]">Weekly Sales (Last 7 Days)</p>
            <TrendingUp className="w-4 h-4 text-[#B95D7C]" />
          </div>
          <p className="font-display text-3xl font-bold text-[#2C2225] mt-1.5 tabular-nums">
            {formatINR(data.weeklyReport.totalSales)}
          </p>
          <p className="text-xs text-[#6E5D62] mt-2">
            Net Profit {formatINR(data.weeklyReport.netProfit)} • {data.weeklyReport.totalCustomers} visits
          </p>
        </div>

        <div className="bg-gradient-to-br from-[#F8E8EE] to-[#F8F1DE] rounded-3xl border border-[#DFC78B] p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-[#8D6A29]">
              Monthly Net Income ({formatMonthLabel(data.month)})
            </p>
            <Receipt className="w-4 h-4 text-[#B0883D]" />
          </div>
          <p className="font-display text-3xl font-bold text-[#2C2225] mt-1.5 tabular-nums">
            {formatINR(data.netIncomeReport.netIncome)}
          </p>
          <p className="text-xs text-[#5E4D52] mt-2">
            Margin {data.netIncomeReport.profitMarginPct}% • Sales {formatINR(data.monthlyReport.totalSales)}
          </p>
        </div>

        <div className="bg-white rounded-3xl border border-[#EDE0BD] p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-[#6E5D62]">Total Salon Customers</p>
            <Users className="w-4 h-4 text-[#B0883D]" />
          </div>
          <p className="font-display text-3xl font-bold text-[#2C2225] mt-1.5 tabular-nums">
            {data.customerStats.totalUniqueCustomers}
          </p>
          <p className="text-xs text-[#6E5D62] mt-2">
            {data.customerStats.totalAllTimeVisits} total recorded visits
          </p>
        </div>
      </div>

      {/* Charts Row 1: 14-Day Daily Sales & Net Profit + Weekly Report */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white rounded-3xl border border-[#EDE0BD]/80 p-5 sm:p-6 shadow-sm">
          <h4 className="font-display text-2xl font-bold text-[#2C2225]">
            Daily Sales &amp; Net Profit (Last 14 Days)
          </h4>
          <p className="text-xs text-[#6E5D62] mb-4">
            Comparing total billed sales, cash/UPI/card received, and daily net profit
          </p>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dailyChartData}>
                <defs>
                  <linearGradient id="salesGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#B95D7C" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#B95D7C" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="profitGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#C9A45C" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#C9A45C" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#EDE0BD" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#6E5D62' }} />
                <YAxis tick={{ fontSize: 11, fill: '#6E5D62' }} />
                <Tooltip
                  formatter={(value) => formatINR(Number(value))}
                  contentStyle={{ borderRadius: '14px', borderColor: '#DFC78B' }}
                />
                <Legend />
                <Area
                  type="monotone"
                  dataKey="totalSales"
                  name="Total Sales"
                  stroke="#B95D7C"
                  strokeWidth={2}
                  fill="url(#salesGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="netProfit"
                  name="Net Profit"
                  stroke="#B0883D"
                  strokeWidth={2}
                  fill="url(#profitGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white rounded-3xl border border-[#EDE0BD]/80 p-5 sm:p-6 shadow-sm">
          <h4 className="font-display text-2xl font-bold text-[#2C2225]">
            Weekly Sales Breakdown (7 Days)
          </h4>
          <p className="text-xs text-[#6E5D62] mb-4">
            {formatIndianDate(data.weeklyReport.startDate)} – {formatIndianDate(data.weeklyReport.endDate)}
          </p>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeklyChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EDE0BD" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#6E5D62' }} />
                <YAxis tick={{ fontSize: 11, fill: '#6E5D62' }} />
                <Tooltip
                  formatter={(value) => formatINR(Number(value))}
                  contentStyle={{ borderRadius: '14px', borderColor: '#DFC78B' }}
                />
                <Legend />
                <Bar dataKey="amountReceived" name="Received" fill="#B95D7C" radius={[6, 6, 0, 0]} />
                <Bar dataKey="expenses" name="Expenses" fill="#DFC78B" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Charts Row 2: Popular Services & Payment Method Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white rounded-3xl border border-[#EDE0BD]/80 p-5 sm:p-6 shadow-sm">
          <h4 className="font-display text-2xl font-bold text-[#2C2225]">
            Popular Services ({formatMonthLabel(data.month)})
          </h4>
          <p className="text-xs text-[#6E5D62] mb-4">
            Most frequently booked salon services and their generated revenue
          </p>
          {data.popularServices.length === 0 ? (
            <p className="text-xs text-[#6E5D62] py-10 text-center">
              No service bookings found for {formatMonthLabel(data.month)}.
            </p>
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.popularServices.slice(0, 8)} layout="vertical" margin={{ left: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#EDE0BD" />
                  <XAxis type="number" tick={{ fontSize: 11, fill: '#6E5D62' }} />
                  <YAxis
                    type="category"
                    dataKey="serviceName"
                    width={115}
                    tick={{ fontSize: 11, fill: '#2C2225' }}
                  />
                  <Tooltip
                    formatter={(value, name) =>
                      name === 'Revenue' ? formatINR(Number(value)) : `${value} bookings`
                    }
                    contentStyle={{ borderRadius: '14px', borderColor: '#DFC78B' }}
                  />
                  <Bar dataKey="revenue" name="Revenue" fill="#C9A45C" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white rounded-3xl border border-[#EDE0BD]/80 p-5 sm:p-6 shadow-sm flex flex-col justify-between">
          <div>
            <h4 className="font-display text-2xl font-bold text-[#2C2225]">
              Payment Method Breakdown
            </h4>
            <p className="text-xs text-[#6E5D62] mb-2">
              {formatMonthLabel(data.month)} collected amounts by Cash, UPI &amp; Card
            </p>
          </div>
          {data.paymentBreakdown.length === 0 ? (
            <p className="text-xs text-[#6E5D62] py-10 text-center">
              No payments recorded in {formatMonthLabel(data.month)}.
            </p>
          ) : (
            <>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={data.paymentBreakdown}
                      dataKey="amountReceived"
                      nameKey="method"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={82}
                      paddingAngle={4}
                    >
                      {data.paymentBreakdown.map((entry, idx) => (
                        <Cell key={entry.method} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(val) => formatINR(Number(val))} />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-1.5 pt-2 border-t border-[#EDE0BD]/60 text-xs">
                {data.paymentBreakdown.map((p) => (
                  <div key={p.method} className="flex justify-between">
                    <span className="font-medium text-[#5E4D52]">
                      {p.method} ({p.visits} entries)
                    </span>
                    <span className="font-bold text-[#2C2225] tabular-nums">
                      {formatINR(p.amountReceived)}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Row 3: Monthly Net Income Trend & Monthly Expense Report */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white rounded-3xl border border-[#EDE0BD]/80 p-5 sm:p-6 shadow-sm">
          <h4 className="font-display text-2xl font-bold text-[#2C2225]">
            Monthly Sales, Expenses &amp; Net Income
          </h4>
          <p className="text-xs text-[#6E5D62] mb-4">
            Month-over-month salon profitability overview
          </p>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyTrendData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EDE0BD" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#6E5D62' }} />
                <YAxis tick={{ fontSize: 11, fill: '#6E5D62' }} />
                <Tooltip
                  formatter={(value) => formatINR(Number(value))}
                  contentStyle={{ borderRadius: '14px', borderColor: '#DFC78B' }}
                />
                <Legend />
                <Bar dataKey="amountReceived" name="Amount Received" fill="#10B981" radius={[6, 6, 0, 0]} />
                <Bar dataKey="expenses" name="Expenses" fill="#F43F5E" radius={[6, 6, 0, 0]} />
                <Bar dataKey="netProfit" name="Net Income" fill="#C9A45C" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white rounded-3xl border border-[#EDE0BD]/80 p-5 sm:p-6 shadow-sm space-y-4">
          <div>
            <h4 className="font-display text-2xl font-bold text-[#2C2225]">
              Monthly Expense &amp; Net Income Summary
            </h4>
            <p className="text-xs text-[#6E5D62]">
              {formatMonthLabel(data.month)} financial statement
            </p>
          </div>

          <div className="rounded-2xl bg-[#FDFBF7] border border-[#EDE0BD] p-4 space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-[#5E4D52]">Total Revenue Received</span>
              <span className="font-bold text-emerald-700 tabular-nums">
                {formatINR(data.netIncomeReport.revenueReceived)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#5E4D52]">Total Monthly Expenses</span>
              <span className="font-bold text-rose-700 tabular-nums">
                -{formatINR(data.netIncomeReport.totalExpenses)}
              </span>
            </div>
            <div className="pt-2 border-t border-[#EDE0BD] flex justify-between font-bold text-base text-[#2C2225]">
              <span>Net Income</span>
              <span className="tabular-nums">{formatINR(data.netIncomeReport.netIncome)}</span>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#6E5D62]">
              Expense Categories ({formatMonthLabel(data.month)})
            </p>
            {data.monthlyExpenses.byCategory.length === 0 ? (
              <p className="text-xs text-[#6E5D62]">No expenses in this month.</p>
            ) : (
              data.monthlyExpenses.byCategory.map((c) => (
                <div
                  key={c.category}
                  className="flex items-center justify-between text-xs py-1.5 border-b border-[#EDE0BD]/50 last:border-0"
                >
                  <span className="font-medium text-[#2C2225]">
                    {c.category} ({c.count})
                  </span>
                  <span className="font-bold text-rose-700 tabular-nums">{formatINR(c.total)}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
