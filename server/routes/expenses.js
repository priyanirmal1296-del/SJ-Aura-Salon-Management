import { Router } from 'express';
import { formatLocalDate, getDb } from '../db.js';

const router = Router();

router.get('/', (req, res) => {
  const db = getDb();
  const today = formatLocalDate();
  const date = req.query.date ? String(req.query.date) : today;
  const month = req.query.month ? String(req.query.month) : date.slice(0, 7);
  const category = req.query.category ? String(req.query.category) : 'All';
  const search = req.query.search ? String(req.query.search).trim().toLowerCase() : '';

  const dailyExpenses = db
    .prepare('SELECT * FROM expenses WHERE expense_date = ? ORDER BY id DESC')
    .all(date);

  const monthConditions = ["substr(expense_date, 1, 7) = ?"];
  const monthParams = [month];

  if (category && category !== 'All') {
    monthConditions.push('category = ?');
    monthParams.push(category);
  }
  if (search) {
    monthConditions.push('(LOWER(title) LIKE ? OR LOWER(description) LIKE ? OR LOWER(category) LIKE ?)');
    monthParams.push(`%${search}%`, `%${search}%`, `%${search}%`);
  }

  const monthlyExpenses = db
    .prepare(`SELECT * FROM expenses WHERE ${monthConditions.join(' AND ')} ORDER BY expense_date DESC, id DESC`)
    .all(...monthParams);

  const dailyTotal = db
    .prepare('SELECT COALESCE(SUM(amount), 0) AS total FROM expenses WHERE expense_date = ?')
    .get(date).total;

  const monthlyTotal = db
    .prepare("SELECT COALESCE(SUM(amount), 0) AS total FROM expenses WHERE substr(expense_date, 1, 7) = ?")
    .get(month).total;

  const byCategory = db
    .prepare(
      `SELECT category, COALESCE(SUM(amount), 0) AS total, COUNT(*) AS count
       FROM expenses
       WHERE substr(expense_date, 1, 7) = ?
       GROUP BY category
       ORDER BY total DESC`
    )
    .all(month);

  res.json({
    date,
    month,
    dailyTotal: Math.round(Number(dailyTotal) * 100) / 100,
    monthlyTotal: Math.round(Number(monthlyTotal) * 100) / 100,
    dailyExpenses,
    monthlyExpenses,
    byCategory,
  });
});

router.post('/', (req, res) => {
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

  const db = getDb();
  const result = db
    .prepare(
      `INSERT INTO expenses (title, amount, expense_date, category, description, is_sample)
       VALUES (?, ?, ?, ?, ?, 0)`
    )
    .run(cleanTitle, Math.round(numAmount * 100) / 100, cleanDate, cleanCategory, cleanDesc);

  const created = db.prepare('SELECT * FROM expenses WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json({ expense: created });
});

router.put('/:id', (req, res) => {
  const id = Number(req.params.id);
  const db = getDb();
  const existing = db.prepare('SELECT * FROM expenses WHERE id = ?').get(id);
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

  db.prepare(
    `UPDATE expenses SET
      title = ?, amount = ?, expense_date = ?, category = ?, description = ?,
      is_sample = 0, updated_at = datetime('now', 'localtime')
    WHERE id = ?`
  ).run(cleanTitle, Math.round(numAmount * 100) / 100, cleanDate, cleanCategory, cleanDesc, id);

  const updated = db.prepare('SELECT * FROM expenses WHERE id = ?').get(id);
  res.json({ expense: updated });
});

router.delete('/:id', (req, res) => {
  const id = Number(req.params.id);
  const db = getDb();
  const existing = db.prepare('SELECT * FROM expenses WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Expense record not found.' });
  }
  db.prepare('DELETE FROM expenses WHERE id = ?').run(id);
  res.json({ ok: true, deletedId: id });
});

export default router;
