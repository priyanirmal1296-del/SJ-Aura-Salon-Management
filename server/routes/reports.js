import { Router } from 'express';
import { formatLocalDate, getDb, shiftLocalDate } from '../db.js';
import { getDailySummaryData } from './visits.js';

const router = Router();

function roundMoney(n) {
  return Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;
}

router.get('/', (req, res) => {
  const db = getDb();
  const today = formatLocalDate();
  const targetDate = req.query.date ? String(req.query.date) : today;
  const targetMonth = req.query.month ? String(req.query.month) : targetDate.slice(0, 7);

  // 1. Daily Sales Report (selected date + last 14 days trend)
  const dailySummary = getDailySummaryData(db, targetDate).summary;

  const daily14Start = shiftLocalDate(-13);
  const dailyVisitsSeries = db
    .prepare(
      `SELECT
        visit_date AS date,
        COUNT(*) AS customers,
        COALESCE(SUM(final_amount), 0) AS totalSales,
        COALESCE(SUM(amount_received), 0) AS amountReceived,
        COALESCE(SUM(remaining_balance), 0) AS pending
      FROM visits
      WHERE visit_date >= ? AND visit_date <= ?
      GROUP BY visit_date
      ORDER BY visit_date ASC`
    )
    .all(daily14Start, today);

  const dailyExpensesSeries = db
    .prepare(
      `SELECT expense_date AS date, COALESCE(SUM(amount), 0) AS expenses
       FROM expenses
       WHERE expense_date >= ? AND expense_date <= ?
       GROUP BY expense_date`
    )
    .all(daily14Start, today);

  const visitByDay = new Map(dailyVisitsSeries.map((r) => [r.date, r]));
  const expByDay = new Map(dailyExpensesSeries.map((r) => [r.date, r.expenses]));

  const dailyTrend = [];
  for (let i = -13; i <= 0; i++) {
    const d = shiftLocalDate(i);
    const v = visitByDay.get(d);
    const expenses = roundMoney(expByDay.get(d) || 0);
    const received = roundMoney(v ? v.amountReceived : 0);
    dailyTrend.push({
      date: d,
      customers: v ? Number(v.customers) : 0,
      totalSales: roundMoney(v ? v.totalSales : 0),
      amountReceived: received,
      pending: roundMoney(v ? v.pending : 0),
      expenses,
      netProfit: roundMoney(received - expenses),
    });
  }

  // 2. Weekly Sales Report (last 7 days)
  const weekStart = shiftLocalDate(-6);
  const weekAgg = db
    .prepare(
      `SELECT
        COUNT(*) AS totalCustomers,
        COALESCE(SUM(final_amount), 0) AS totalSales,
        COALESCE(SUM(discount), 0) AS totalDiscounts,
        COALESCE(SUM(amount_received), 0) AS amountReceived,
        COALESCE(SUM(remaining_balance), 0) AS pending
      FROM visits
      WHERE visit_date >= ? AND visit_date <= ?`
    )
    .get(weekStart, today);
  const weekExp = db
    .prepare('SELECT COALESCE(SUM(amount), 0) AS total FROM expenses WHERE expense_date >= ? AND expense_date <= ?')
    .get(weekStart, today).total;

  const weeklyReport = {
    startDate: weekStart,
    endDate: today,
    totalCustomers: Number(weekAgg.totalCustomers || 0),
    totalSales: roundMoney(weekAgg.totalSales),
    totalDiscounts: roundMoney(weekAgg.totalDiscounts),
    amountReceived: roundMoney(weekAgg.amountReceived),
    pending: roundMoney(weekAgg.pending),
    expenses: roundMoney(weekExp),
    netProfit: roundMoney(weekAgg.amountReceived - weekExp),
    days: dailyTrend.slice(-7),
  };

  // 3. Monthly Sales Report (selected month + last 6 months trend)
  const monthAgg = db
    .prepare(
      `SELECT
        COUNT(*) AS totalCustomers,
        COALESCE(SUM(final_amount), 0) AS totalSales,
        COALESCE(SUM(discount), 0) AS totalDiscounts,
        COALESCE(SUM(amount_received), 0) AS amountReceived,
        COALESCE(SUM(remaining_balance), 0) AS pending,
        COALESCE(SUM(CASE WHEN payment_method = 'Cash' THEN amount_received ELSE 0 END), 0) AS cashReceived,
        COALESCE(SUM(CASE WHEN payment_method = 'UPI' THEN amount_received ELSE 0 END), 0) AS upiReceived,
        COALESCE(SUM(CASE WHEN payment_method = 'Card' THEN amount_received ELSE 0 END), 0) AS cardReceived
      FROM visits
      WHERE substr(visit_date, 1, 7) = ?`
    )
    .get(targetMonth);

  const monthExpAgg = db
    .prepare("SELECT COALESCE(SUM(amount), 0) AS total FROM expenses WHERE substr(expense_date, 1, 7) = ?")
    .get(targetMonth);

  const monthlyVisitsTrend = db
    .prepare(
      `SELECT
        substr(visit_date, 1, 7) AS month,
        COUNT(*) AS customers,
        COALESCE(SUM(final_amount), 0) AS totalSales,
        COALESCE(SUM(amount_received), 0) AS amountReceived
      FROM visits
      GROUP BY substr(visit_date, 1, 7)
      ORDER BY month DESC
      LIMIT 6`
    )
    .all()
    .reverse();

  const monthlyExpTrend = db
    .prepare(
      `SELECT substr(expense_date, 1, 7) AS month, COALESCE(SUM(amount), 0) AS expenses
       FROM expenses
       GROUP BY substr(expense_date, 1, 7)`
    )
    .all();
  const expByMonth = new Map(monthlyExpTrend.map((r) => [r.month, roundMoney(r.expenses)]));

  const monthlyTrend = monthlyVisitsTrend.map((m) => {
    const expenses = expByMonth.get(m.month) || 0;
    const received = roundMoney(m.amountReceived);
    return {
      month: m.month,
      customers: Number(m.customers),
      totalSales: roundMoney(m.totalSales),
      amountReceived: received,
      expenses,
      netProfit: roundMoney(received - expenses),
    };
  });

  // 4. Total Customers (all-time unique + visits)
  const totalUniqueCustomers = db.prepare('SELECT COUNT(*) AS cnt FROM customers').get().cnt;
  const totalAllTimeVisits = db.prepare('SELECT COUNT(*) AS cnt FROM visits').get().cnt;

  // 5. Popular Services (for selected month, plus all-time fallback info)
  const popularServices = db
    .prepare(
      `SELECT
        vs.service_name AS serviceName,
        SUM(vs.quantity) AS count,
        COALESCE(SUM(vs.price * vs.quantity), 0) AS revenue
      FROM visit_services vs
      JOIN visits v ON v.id = vs.visit_id
      WHERE substr(v.visit_date, 1, 7) = ?
      GROUP BY vs.service_name
      ORDER BY count DESC, revenue DESC
      LIMIT 12`
    )
    .all(targetMonth)
    .map((r) => ({
      serviceName: r.serviceName,
      count: Number(r.count),
      revenue: roundMoney(r.revenue),
    }));

  // 6. Payment Method Breakdown (selected month)
  const paymentBreakdown = db
    .prepare(
      `SELECT
        payment_method AS method,
        COUNT(*) AS visits,
        COALESCE(SUM(amount_received), 0) AS amountReceived,
        COALESCE(SUM(final_amount), 0) AS totalBilled
      FROM visits
      WHERE substr(visit_date, 1, 7) = ?
      GROUP BY payment_method
      ORDER BY amountReceived DESC`
    )
    .all(targetMonth)
    .map((r) => ({
      method: r.method,
      visits: Number(r.visits),
      amountReceived: roundMoney(r.amountReceived),
      totalBilled: roundMoney(r.totalBilled),
    }));

  // 7. Monthly Expense Report by Category
  const monthlyExpensesByCategory = db
    .prepare(
      `SELECT category, COUNT(*) AS count, COALESCE(SUM(amount), 0) AS total
       FROM expenses
       WHERE substr(expense_date, 1, 7) = ?
       GROUP BY category
       ORDER BY total DESC`
    )
    .all(targetMonth)
    .map((r) => ({
      category: r.category,
      count: Number(r.count),
      total: roundMoney(r.total),
    }));

  const monthReceived = roundMoney(monthAgg.amountReceived);
  const monthExpensesTotal = roundMoney(monthExpAgg.total);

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
      totalCustomers: Number(monthAgg.totalCustomers || 0),
      totalSales: roundMoney(monthAgg.totalSales),
      totalDiscounts: roundMoney(monthAgg.totalDiscounts),
      amountReceived: monthReceived,
      pending: roundMoney(monthAgg.pending),
      cashReceived: roundMoney(monthAgg.cashReceived),
      upiReceived: roundMoney(monthAgg.upiReceived),
      cardReceived: roundMoney(monthAgg.cardReceived),
      expenses: monthExpensesTotal,
      netProfit: roundMoney(monthReceived - monthExpensesTotal),
      trend: monthlyTrend,
    },
    customerStats: {
      totalUniqueCustomers: Number(totalUniqueCustomers),
      totalAllTimeVisits: Number(totalAllTimeVisits),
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
