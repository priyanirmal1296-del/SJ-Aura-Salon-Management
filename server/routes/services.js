import { Router } from 'express';
import { getDb } from '../db.js';

const router = Router();

router.get('/', (req, res) => {
  const db = getDb();
  const activeOnly = req.query.activeOnly === 'true';
  const rows = activeOnly
    ? db.prepare('SELECT * FROM services WHERE is_active = 1 ORDER BY category ASC, name ASC').all()
    : db.prepare('SELECT * FROM services ORDER BY is_active DESC, category ASC, name ASC').all();
  res.json({ services: rows });
});

router.post('/', (req, res) => {
  const { name, category = 'Other', price, isActive = true } = req.body || {};
  const trimmedName = String(name || '').trim();
  const numPrice = Number(price);

  if (!trimmedName) {
    return res.status(400).json({ error: 'Service name is required.' });
  }
  if (!Number.isFinite(numPrice) || numPrice < 0) {
    return res.status(400).json({ error: 'Service price must be a valid non-negative number.' });
  }

  const db = getDb();
  const duplicate = db
    .prepare('SELECT id FROM services WHERE LOWER(name) = LOWER(?)')
    .get(trimmedName);
  if (duplicate) {
    return res.status(409).json({ error: `A service named "${trimmedName}" already exists.` });
  }

  const result = db
    .prepare(
      'INSERT INTO services (name, category, price, is_active, is_sample) VALUES (?, ?, ?, ?, 0)'
    )
    .run(trimmedName, String(category || 'Other').trim(), Math.round(numPrice * 100) / 100, isActive ? 1 : 0);

  const created = db.prepare('SELECT * FROM services WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json({ service: created });
});

router.put('/:id', (req, res) => {
  const id = Number(req.params.id);
  const { name, category, price, is_active, isActive } = req.body || {};
  const db = getDb();
  const existing = db.prepare('SELECT * FROM services WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Service not found.' });
  }

  const nextName = name !== undefined ? String(name).trim() : existing.name;
  const nextCategory = category !== undefined ? String(category).trim() || 'Other' : existing.category;
  const nextPrice = price !== undefined ? Number(price) : existing.price;
  const activeFlag = is_active !== undefined ? is_active : isActive;
  const nextActive = activeFlag !== undefined ? (activeFlag ? 1 : 0) : existing.is_active;

  if (!nextName) {
    return res.status(400).json({ error: 'Service name cannot be empty.' });
  }
  if (!Number.isFinite(nextPrice) || nextPrice < 0) {
    return res.status(400).json({ error: 'Service price must be a valid non-negative number.' });
  }

  const duplicate = db
    .prepare('SELECT id FROM services WHERE LOWER(name) = LOWER(?) AND id != ?')
    .get(nextName, id);
  if (duplicate) {
    return res.status(409).json({ error: `Another service named "${nextName}" already exists.` });
  }

  db.prepare(
    'UPDATE services SET name = ?, category = ?, price = ?, is_active = ? WHERE id = ?'
  ).run(nextName, nextCategory, Math.round(nextPrice * 100) / 100, nextActive, id);

  const updated = db.prepare('SELECT * FROM services WHERE id = ?').get(id);
  res.json({ service: updated });
});

router.delete('/:id', (req, res) => {
  const id = Number(req.params.id);
  const db = getDb();
  const existing = db.prepare('SELECT * FROM services WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Service not found.' });
  }

  db.prepare('DELETE FROM services WHERE id = ?').run(id);
  res.json({ ok: true, deletedId: id });
});

export default router;
