import { Router } from 'express';
import {
  formatLocalDate,
  formatLocalDateTime,
  getDb,
  getNextSequence,
  stripId,
  stripIds,
} from '../db.js';

const router = Router();

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function roundMoney(n) {
  return Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;
}

router.get('/', async (req, res) => {
  const db = await getDb();
  const today = formatLocalDate();
  const date = req.query.date ? String(req.query.date) : today;
  const month = req.query.month ? String(req.query.month) : date.slice(0, 7);
  const category = req.query.category ? String(req.query.category) : 'All';
  const search = req.query.search ? String(req.query.search).trim() : '';

  const dailyExpenses = stripIds(
    await db.collection('expenses').find({ expense_date: date }).sort({ id: -1 }).toArray()
  );

  const monthFilter = {
    expense_date: { $regex: `^${escapeRegex(month)}` },
  };
  if (category && category !== 'All') {
    monthFilter.category = category;
  }
  if (search) {
    const q = escapeRegex(search);
    monthFilter.$or = [
      { title: { $regex: q, $options: 'i' } },
      { description: { $regex: q, $options: 'i' } },
      { category: { $regex: q, $options: 'i' } },
    ];
  }

  const [monthlyExpensesRaw, allMonthExpenses] = await Promise.all([
    db.collection('expenses').find(monthFilter).sort({ expense_date: -1, id: -1 }).toArray(),
    db.collection('expenses').find({ expense_date: { $regex: `^${escapeRegex(month)}` } }).toArray(),
  ]);

  const dailyTotal = dailyExpenses.reduce((sum, e) => sum + Number(e.amount || 0), 0);
  const monthlyTotal = allMonthExpenses.reduce((sum, e) => sum + Number(e.amount || 0), 0);

  const catMap = new Map();
  for (const e of allMonthExpenses) {
    const cur = catMap.get(e.category) || { category: e.category, total: 0, count: 0 };
    cur.total += Number(e.amount || 0);
    cur.count += 1;
    catMap.set(e.category, cur);
  }

  const byCategory = Array.from(catMap.values())
    .map((c) => ({ category: c.category, total: roundMoney(c.total), count: c.count }))
    .sort((a, b) => b.total - a.total);

  res.json({
    date,
    month,
    dailyTotal: roundMoney(dailyTotal),
    monthlyTotal: roundMoney(monthlyTotal),
    dailyExpenses,
    monthlyExpenses: stripIds(monthlyExpensesRaw),
    byCategory,
  });
});

router.post('/', async (req, res) => {
  const { title, amount, expenseDate, category = 'Other expenses', description = '' } = req.body || {};
  const cleanTitle = String(title || '').trim();
  const numAmount = Number(amount);
  const cleanDate = String(expenseDate || formatLocalDate()).trim();
  const cleanCategory = String(category || 'Other expenses').trim();
  const cleanDesc = String(description || '').trim();

  if (!cleanTitle) {
    return res.status(400).json({ error: 'Expense title is required.' });
  }
  if (!Number.isFinite(numAmount) || numAmount <= 0) {
    return res.status(400).json({ error: 'Expense amount must be greater than ₹0.' });
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
    return res.status(400).json({ error: 'Valid expense date is required.' });
  }

  const db = await getDb();
  const id = await getNextSequence(db, 'expenses');
  const now = formatLocalDateTime();
  const doc = {
    id,
    title: cleanTitle,
    amount: Math.round(numAmount * 100) / 100,
    expense_date: cleanDate,
    category: cleanCategory,
    description: cleanDesc,
    is_sample: 0,
    created_at: now,
    updated_at: now,
  };

  await db.collection('expenses').insertOne(doc);
  res.status(201).json({ expense: stripId(doc) });
});

router.put('/:id', async (req, res) => {
  const id = Number(req.params.id);
  const db = await getDb();
  const existing = await db.collection('expenses').findOne({ id });
  if (!existing) {
    return res.status(404).json({ error: 'Expense record not found.' });
  }

  const { title, amount, expenseDate, category, description } = req.body || {};
  const cleanTitle = title !== undefined ? String(title).trim() : existing.title;
  const numAmount = amount !== undefined ? Number(amount) : existing.amount;
  const cleanDate = expenseDate !== undefined ? String(expenseDate).trim() : existing.expense_date;
  const cleanCategory = category !== undefined ? String(category).trim() : existing.category;
  const cleanDesc = description !== undefined ? String(description).trim() : existing.description;

  if (!cleanTitle) {
    return res.status(400).json({ error: 'Expense title cannot be empty.' });
  }
  if (!Number.isFinite(numAmount) || numAmount <= 0) {
    return res.status(400).json({ error: 'Expense amount must be greater than ₹0.' });
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
    return res.status(400).json({ error: 'Valid expense date is required.' });
  }

  await db.collection('expenses').updateOne(
    { id },
    {
      $set: {
        title: cleanTitle,
        amount: Math.round(numAmount * 100) / 100,
        expense_date: cleanDate,
        category: cleanCategory,
        description: cleanDesc,
        is_sample: 0,
        updated_at: formatLocalDateTime(),
      },
    }
  );

  const updated = await db.collection('expenses').findOne({ id });
  res.json({ expense: stripId(updated) });
});

router.delete('/:id', async (req, res) => {
  const id = Number(req.params.id);
  const db = await getDb();
  const existing = await db.collection('expenses').findOne({ id });
  if (!existing) {
    return res.status(404).json({ error: 'Expense record not found.' });
  }
  await db.collection('expenses').deleteOne({ id });
  res.json({ ok: true, deletedId: id });
});

export default router;
