import { Router } from 'express';
import { formatLocalDate, getDb, shiftLocalDate } from '../db.js';
import { getDailySummaryData } from './visits.js';

const router = Router();

function roundMoney(n) {
  return Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;
}

router.get('/', async (req, res) => {
  const db = await getDb();
  const today = formatLocalDate();
  const targetDate = req.query.date ? String(req.query.date) : today;
  const targetMonth = req.query.month ? String(req.query.month) : targetDate.slice(0, 7);

  const dailySummary = (await getDailySummaryData(db, targetDate)).summary;

  const daily14Start = shiftLocalDate(-13);
  const [allVisits, allExpenses, totalUniqueCustomers] = await Promise.all([
    db.collection('visits').find({}).toArray(),
    db.collection('expenses').find({}).toArray(),
    db.collection('customers').countDocuments(),
  ]);

  // 1. Last 14 days trend
  const visitByDay = new Map();
  for (const v of allVisits) {
    if (v.visit_date < daily14Start || v.visit_date > today) continue;
    const cur = visitByDay.get(v.visit_date) || {
      customers: 0,
      totalSales: 0,
      amountReceived: 0,
      pending: 0,
    };
    cur.customers += 1;
    cur.totalSales += Number(v.final_amount || 0);
    cur.amountReceived += Number(v.amount_received || 0);
    cur.pending += Number(v.remaining_balance || 0);
    visitByDay.set(v.visit_date, cur);
  }

  const expByDay = new Map();
  for (const e of allExpenses) {
    if (e.expense_date < daily14Start || e.expense_date > today) continue;
    expByDay.set(e.expense_date, (expByDay.get(e.expense_date) || 0) + Number(e.amount || 0));
  }

  const dailyTrend = [];
  for (let i = -13; i <= 0; i++) {
    const d = shiftLocalDate(i);
    const v = visitByDay.get(d);
    const expenses = roundMoney(expByDay.get(d) || 0);
    const received = roundMoney(v ? v.amountReceived : 0);
    dailyTrend.push({
      date: d,
      customers: v ? v.customers : 0,
      totalSales: roundMoney(v ? v.totalSales : 0),
      amountReceived: received,
      pending: roundMoney(v ? v.pending : 0),
      expenses,
      netProfit: roundMoney(received - expenses),
    });
  }

  // 2. Weekly Sales Report (last 7 days)
  const weekStart = shiftLocalDate(-6);
  const weekStats = {
    totalCustomers: 0,
    totalSales: 0,
    totalDiscounts: 0,
    amountReceived: 0,
    pending: 0,
  };
  for (const v of allVisits) {
    if (v.visit_date < weekStart || v.visit_date > today) continue;
    weekStats.totalCustomers += 1;
    weekStats.totalSales += Number(v.final_amount || 0);
    weekStats.totalDiscounts += Number(v.discount || 0);
    weekStats.amountReceived += Number(v.amount_received || 0);
    weekStats.pending += Number(v.remaining_balance || 0);
  }
  const weekExp = allExpenses
    .filter((e) => e.expense_date >= weekStart && e.expense_date <= today)
    .reduce((sum, e) => sum + Number(e.amount || 0), 0);

  const weeklyReport = {
    startDate: weekStart,
    endDate: today,
    totalCustomers: weekStats.totalCustomers,
    totalSales: roundMoney(weekStats.totalSales),
    totalDiscounts: roundMoney(weekStats.totalDiscounts),
    amountReceived: roundMoney(weekStats.amountReceived),
    pending: roundMoney(weekStats.pending),
    expenses: roundMoney(weekExp),
    netProfit: roundMoney(weekStats.amountReceived - weekExp),
    days: dailyTrend.slice(-7),
  };

  // 3. Monthly Sales Report + last 6 months trend
  const monthVisits = allVisits.filter((v) => String(v.visit_date || '').startsWith(targetMonth));
  const monthExpenses = allExpenses.filter((e) =>
    String(e.expense_date || '').startsWith(targetMonth)
  );

  let monthTotalSales = 0;
  let monthTotalDiscounts = 0;
  let monthReceivedRaw = 0;
  let monthPending = 0;
  let cashReceived = 0;
  let upiReceived = 0;
  let cardReceived = 0;
  const paymentMap = new Map();

  for (const v of monthVisits) {
    const finalAmt = Number(v.final_amount || 0);
    const recv = Number(v.amount_received || 0);
    monthTotalSales += finalAmt;
    monthTotalDiscounts += Number(v.discount || 0);
    monthReceivedRaw += recv;
    monthPending += Number(v.remaining_balance || 0);
    if (v.payment_method === 'Cash') cashReceived += recv;
    else if (v.payment_method === 'UPI') upiReceived += recv;
    else if (v.payment_method === 'Card') cardReceived += recv;

    const pCur = paymentMap.get(v.payment_method) || {
      method: v.payment_method,
      visits: 0,
      amountReceived: 0,
      totalBilled: 0,
    };
    pCur.visits += 1;
    pCur.amountReceived += recv;
    pCur.totalBilled += finalAmt;
    paymentMap.set(v.payment_method, pCur);
  }

  const visitsByMonth = new Map();
  for (const v of allVisits) {
    const m = String(v.visit_date || '').slice(0, 7);
    if (!m) continue;
    const cur = visitsByMonth.get(m) || { month: m, customers: 0, totalSales: 0, amountReceived: 0 };
    cur.customers += 1;
    cur.totalSales += Number(v.final_amount || 0);
    cur.amountReceived += Number(v.amount_received || 0);
    visitsByMonth.set(m, cur);
  }

  const expByMonth = new Map();
  for (const e of allExpenses) {
    const m = String(e.expense_date || '').slice(0, 7);
    if (!m) continue;
    expByMonth.set(m, (expByMonth.get(m) || 0) + Number(e.amount || 0));
  }

  const monthlyTrend = Array.from(visitsByMonth.values())
    .sort((a, b) => b.month.localeCompare(a.month))
    .slice(0, 6)
    .reverse()
    .map((m) => {
      const expenses = roundMoney(expByMonth.get(m.month) || 0);
      const received = roundMoney(m.amountReceived);
      return {
        month: m.month,
        customers: m.customers,
        totalSales: roundMoney(m.totalSales),
        amountReceived: received,
        expenses,
        netProfit: roundMoney(received - expenses),
      };
    });

  // 4. Popular Services (selected month)
  const monthVisitIds = monthVisits.map((v) => v.id);
  const monthLineItems =
    monthVisitIds.length > 0
      ? await db
          .collection('visit_services')
          .find({ visit_id: { $in: monthVisitIds } })
          .toArray()
      : [];

  const svcMap = new Map();
  for (const line of monthLineItems) {
    const cur = svcMap.get(line.service_name) || {
      serviceName: line.service_name,
      count: 0,
      revenue: 0,
    };
    const qty = Number(line.quantity || 1);
    cur.count += qty;
    cur.revenue += Number(line.price || 0) * qty;
    svcMap.set(line.service_name, cur);
  }

  const popularServices = Array.from(svcMap.values())
    .map((s) => ({
      serviceName: s.serviceName,
      count: s.count,
      revenue: roundMoney(s.revenue),
    }))
    .sort((a, b) => b.count - a.count || b.revenue - a.revenue)
    .slice(0, 12);

  // 5. Payment breakdown
  const paymentBreakdown = Array.from(paymentMap.values())
    .map((p) => ({
      method: p.method,
      visits: p.visits,
      amountReceived: roundMoney(p.amountReceived),
      totalBilled: roundMoney(p.totalBilled),
    }))
    .sort((a, b) => b.amountReceived - a.amountReceived);

  // 6. Monthly expenses by category
  const expCatMap = new Map();
  for (const e of monthExpenses) {
    const cur = expCatMap.get(e.category) || { category: e.category, count: 0, total: 0 };
    cur.count += 1;
    cur.total += Number(e.amount || 0);
    expCatMap.set(e.category, cur);
  }

  const monthlyExpensesByCategory = Array.from(expCatMap.values())
    .map((c) => ({ category: c.category, count: c.count, total: roundMoney(c.total) }))
    .sort((a, b) => b.total - a.total);

  const monthReceived = roundMoney(monthReceivedRaw);
  const monthExpensesTotal = roundMoney(
    monthExpenses.reduce((sum, e) => sum + Number(e.amount || 0), 0)
  );

  res.json({
    date: targetDate,
    month: targetMonth,
    dailyReport: {
      date: targetDate,
      summary: dailySummary,
      trend14Days: dailyTrend,
    },
    weeklyReport,
    monthlyReport: {
      month: targetMonth,
      totalCustomers: monthVisits.length,
      totalSales: roundMoney(monthTotalSales),
      totalDiscounts: roundMoney(monthTotalDiscounts),
      amountReceived: monthReceived,
      pending: roundMoney(monthPending),
      cashReceived: roundMoney(cashReceived),
      upiReceived: roundMoney(upiReceived),
      cardReceived: roundMoney(cardReceived),
      expenses: monthExpensesTotal,
      netProfit: roundMoney(monthReceived - monthExpensesTotal),
      trend: monthlyTrend,
    },
    customerStats: {
      totalUniqueCustomers,
      totalAllTimeVisits: allVisits.length,
    },
    popularServices,
    paymentBreakdown,
    monthlyExpenses: {
      month: targetMonth,
      total: monthExpensesTotal,
      byCategory: monthlyExpensesByCategory,
    },
    netIncomeReport: {
      month: targetMonth,
      revenueReceived: monthReceived,
      totalExpenses: monthExpensesTotal,
      netIncome: roundMoney(monthReceived - monthExpensesTotal),
      profitMarginPct:
        monthReceived > 0 ? roundMoney(((monthReceived - monthExpensesTotal) / monthReceived) * 100) : 0,
      monthlyTrend,
    },
  });
});

export default router;
