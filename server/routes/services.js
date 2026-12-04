import { Router } from 'express';
import { formatLocalDateTime, getDb, getNextSequence, stripId, stripIds } from '../db.js';

const router = Router();

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

router.get('/', async (req, res) => {
  const db = await getDb();
  const activeOnly = req.query.activeOnly === 'true';
  const filter = activeOnly ? { is_active: 1 } : {};
  const sort = activeOnly
    ? { category: 1, name: 1 }
    : { is_active: -1, category: 1, name: 1 };

  const rows = await db.collection('services').find(filter).sort(sort).toArray();
  res.json({ services: stripIds(rows) });
});

router.post('/', async (req, res) => {
  const { name, category = 'Other', price, isActive = true } = req.body || {};
  const trimmedName = String(name || '').trim();
  const numPrice = Number(price);

  if (!trimmedName) {
    return res.status(400).json({ error: 'Service name is required.' });
  }
  if (!Number.isFinite(numPrice) || numPrice < 0) {
    return res.status(400).json({ error: 'Service price must be a valid non-negative number.' });
  }

  const db = await getDb();
  const duplicate = await db.collection('services').findOne({
    name: { $regex: `^${escapeRegex(trimmedName)}$`, $options: 'i' },
  });
  if (duplicate) {
    return res.status(409).json({ error: `A service named "${trimmedName}" already exists.` });
  }

  const id = await getNextSequence(db, 'services');
  const doc = {
    id,
    name: trimmedName,
    category: String(category || 'Other').trim(),
    price: Math.round(numPrice * 100) / 100,
    is_active: isActive ? 1 : 0,
    is_sample: 0,
    created_at: formatLocalDateTime(),
  };

  await db.collection('services').insertOne(doc);
  res.status(201).json({ service: stripId(doc) });
});

router.put('/:id', async (req, res) => {
  const id = Number(req.params.id);
  const { name, category, price, is_active, isActive } = req.body || {};
  const db = await getDb();
  const existing = await db.collection('services').findOne({ id });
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

  const duplicate = await db.collection('services').findOne({
    name: { $regex: `^${escapeRegex(nextName)}$`, $options: 'i' },
    id: { $ne: id },
  });
  if (duplicate) {
    return res.status(409).json({ error: `Another service named "${nextName}" already exists.` });
  }

  await db.collection('services').updateOne(
    { id },
    {
      $set: {
        name: nextName,
        category: nextCategory,
        price: Math.round(nextPrice * 100) / 100,
        is_active: nextActive,
      },
    }
  );

  const updated = await db.collection('services').findOne({ id });
  res.json({ service: stripId(updated) });
});

router.delete('/:id', async (req, res) => {
  const id = Number(req.params.id);
  const db = await getDb();
  const existing = await db.collection('services').findOne({ id });
  if (!existing) {
    return res.status(404).json({ error: 'Service not found.' });
  }

  await db.collection('services').deleteOne({ id });
  res.json({ ok: true, deletedId: id });
});

export default router;
