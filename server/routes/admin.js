import { Router } from 'express';
import { hashPassword } from '../auth.js';
import { formatLocalDateTime, getDb, getNextSequence, stripIds } from '../db.js';

const router = Router();
const VALID_ROLES = new Set(['owner', 'staff']);

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function roundMoney(val) {
  return Math.round((Number(val || 0) + Number.EPSILON) * 100) / 100;
}

function sanitizeUser(doc) {
  return {
    id: doc.id,
    username: doc.username,
    displayName: doc.display_name,
    role: doc.role,
    created_at: doc.created_at,
  };
}

router.get('/overview', async (_req, res) => {
  const db = await getDb();

  const [
    usersRaw,
    services,
    customersCount,
    allVisitsRaw,
    visitServicesCount,
    paymentsRaw,
    allExpensesRaw,
  ] = await Promise.all([
    db.collection('users').find({}).sort({ id: 1 }).toArray(),
    db.collection('services').find({}, { projection: { is_active: 1 } }).toArray(),
    db.collection('customers').countDocuments(),
    db.collection('visits').find({}).sort({ visit_date: -1, visit_time: -1, id: -1 }).toArray(),
    db.collection('visit_services').countDocuments(),
    db.collection('payments').find({}).sort({ id: -1 }).limit(30).toArray(),
    db.collection('expenses').find({}, { projection: { amount: 1 } }).toArray(),
  ]);

  let totalSales = 0;
  let totalRevenueReceived = 0;
  let totalPendingAmount = 0;
  const pendingRaw = [];
  const visitById = new Map();

  for (const v of allVisitsRaw) {
    visitById.set(v.id, v);
    totalSales += Number(v.final_amount || 0);
    totalRevenueReceived += Number(v.amount_received || 0);
    if (Number(v.remaining_balance || 0) > 0) {
      totalPendingAmount += Number(v.remaining_balance || 0);
      pendingRaw.push(v);
    }
  }

  const totalExpenses = allExpensesRaw.reduce((sum, e) => sum + Number(e.amount || 0), 0);
  const roundedRevenue = roundMoney(totalRevenueReceived);
  const roundedExpenses = roundMoney(totalExpenses);

  const pendingVisitIds = pendingRaw.map((v) => v.id);
  const [pendingSvcRows, pendingPayRows] =
    pendingVisitIds.length > 0
      ? await Promise.all([
          db
            .collection('visit_services')
            .find({ visit_id: { $in: pendingVisitIds } })
            .sort({ id: 1 })
            .toArray(),
          db
            .collection('payments')
            .find({ visit_id: { $in: pendingVisitIds } })
            .sort({ id: 1 })
            .toArray(),
        ])
      : [[], []];

  const svcByVisit = new Map();
  for (const s of stripIds(pendingSvcRows)) {
    if (!svcByVisit.has(s.visit_id)) svcByVisit.set(s.visit_id, []);
    svcByVisit.get(s.visit_id).push(s);
  }
  const payByVisit = new Map();
  for (const p of stripIds(pendingPayRows)) {
    if (!payByVisit.has(p.visit_id)) payByVisit.set(p.visit_id, []);
    payByVisit.get(p.visit_id).push(p);
  }

  const pendingVisits = stripIds(pendingRaw).map((v) => ({
    ...v,
    services: svcByVisit.get(v.id) || [],
    payments: payByVisit.get(v.id) || [],
  }));

  const recentPayments = stripIds(paymentsRaw).map((p) => {
    const parent = visitById.get(p.visit_id);
    return {
      ...p,
      entry_number: parent?.entry_number ?? null,
      customer_name: parent?.customer_name ?? 'Unknown',
      customer_mobile: parent?.customer_mobile ?? '',
    };
  });

  res.json({
    totals: {
      totalRevenueReceived: roundedRevenue,
      totalSales: roundMoney(totalSales),
      totalExpenses: roundedExpenses,
      netProfit: roundMoney(roundedRevenue - roundedExpenses),
      totalPendingAmount: roundMoney(totalPendingAmount),
      pendingVisitCount: pendingVisits.length,
      totalVisits: allVisitsRaw.length,
      totalCustomers: customersCount,
      totalServices: services.length,
      activeServices: services.filter((s) => Number(s.is_active) === 1).length,
      totalUsers: usersRaw.length,
    },
    collections: {
      users: usersRaw.length,
      services: services.length,
      customers: customersCount,
      visits: allVisitsRaw.length,
      visit_services: visitServicesCount,
      payments: await db.collection('payments').countDocuments(),
      expenses: allExpensesRaw.length,
    },
    databaseEngine: `MongoDB Atlas (${process.env.MONGODB_DB_NAME || 'sj_aura'})`,
    users: usersRaw.map(sanitizeUser),
    pendingVisits,
    recentPayments,
  });
});

router.post('/users', async (req, res) => {
  const { username, displayName, password, role = 'staff' } = req.body || {};
  const cleanUsername = String(username || '').trim().toLowerCase();
  const cleanDisplayName = String(displayName || '').trim() || cleanUsername;
  const cleanRole = String(role || 'staff').trim().toLowerCase();

  if (!/^[a-z0-9._-]{3,32}$/.test(cleanUsername)) {
    return res.status(400).json({
      error: 'Username must be 3–32 characters (letters, numbers, dots, underscores, or hyphens).',
    });
  }
  if (!password || String(password).length < 4) {
    return res.status(400).json({ error: 'Password must be at least 4 characters long.' });
  }
  if (!VALID_ROLES.has(cleanRole)) {
    return res.status(400).json({ error: 'Role must be owner or staff.' });
  }

  const db = await getDb();
  const duplicate = await db.collection('users').findOne({
    username: { $regex: `^${escapeRegex(cleanUsername)}$`, $options: 'i' },
  });
  if (duplicate) {
    return res.status(409).json({ error: `Username "@${cleanUsername}" is already taken.` });
  }

  const id = await getNextSequence(db, 'users');
  const doc = {
    id,
    username: cleanUsername,
    display_name: cleanDisplayName,
    password_hash: hashPassword(String(password)),
    role: cleanRole,
    created_at: formatLocalDateTime(),
  };

  await db.collection('users').insertOne(doc);
  res.status(201).json({ user: sanitizeUser(doc) });
});

router.put('/users/:id', async (req, res) => {
  const id = Number(req.params.id);
  const { displayName, role, newPassword } = req.body || {};
  const db = await getDb();

  const existing = await db.collection('users').findOne({ id });
  if (!existing) {
    return res.status(404).json({ error: 'User account not found.' });
  }

  const updates = {};
  if (displayName !== undefined) {
    const trimmed = String(displayName).trim();
    if (!trimmed) {
      return res.status(400).json({ error: 'Display name cannot be empty.' });
    }
    updates.display_name = trimmed;
  }

  if (role !== undefined) {
    const cleanRole = String(role).trim().toLowerCase();
    if (!VALID_ROLES.has(cleanRole)) {
      return res.status(400).json({ error: 'Role must be owner or staff.' });
    }
    if (existing.role === 'owner' && cleanRole !== 'owner') {
      const ownerCount = await db.collection('users').countDocuments({ role: 'owner' });
      if (ownerCount <= 1) {
        return res.status(400).json({ error: 'Cannot remove owner role from the only owner.' });
      }
    }
    updates.role = cleanRole;
  }

  if (newPassword !== undefined && newPassword !== '') {
    if (String(newPassword).length < 4) {
      return res.status(400).json({ error: 'New password must be at least 4 characters long.' });
    }
    updates.password_hash = hashPassword(String(newPassword));
  }

  if (Object.keys(updates).length > 0) {
    await db.collection('users').updateOne({ id }, { $set: updates });
  }

  const updated = await db.collection('users').findOne({ id });
  res.json({ user: sanitizeUser(updated) });
});

router.delete('/users/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (req.user?.uid === id) {
    return res.status(400).json({ error: 'You cannot delete the currently signed-in account.' });
  }

  const db = await getDb();
  const existing = await db.collection('users').findOne({ id });
  if (!existing) {
    return res.status(404).json({ error: 'User account not found.' });
  }

  if (existing.role === 'owner') {
    const ownerCount = await db.collection('users').countDocuments({ role: 'owner' });
    if (ownerCount <= 1) {
      return res.status(400).json({ error: 'Cannot delete the only owner account.' });
    }
  }

  await db.collection('users').deleteOne({ id });
  res.json({ ok: true, deletedId: id });
});

export default router;
