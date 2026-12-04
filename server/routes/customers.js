import { Router } from 'express';
import { getDb, stripId, stripIds } from '../db.js';

const router = Router();

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function roundMoney(n) {
  return Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;
}

router.get('/', async (req, res) => {
  const db = await getDb();
  const search = String(req.query.search || '').trim();

  const filter = search
    ? {
        $or: [
          { name: { $regex: escapeRegex(search), $options: 'i' } },
          { mobile: { $regex: escapeRegex(search), $options: 'i' } },
        ],
      }
    : {};

  const [customersRaw, visits] = await Promise.all([
    db.collection('customers').find(filter).toArray(),
    db
      .collection('visits')
      .find(
        {},
        { projection: { customer_id: 1, final_amount: 1, amount_received: 1, remaining_balance: 1, visit_date: 1 } }
      )
      .toArray(),
  ]);

  const aggByCustomer = new Map();
  for (const v of visits) {
    const cid = v.customer_id;
    let entry = aggByCustomer.get(cid);
    if (!entry) {
      entry = { visitCount: 0, totalBilled: 0, totalSpent: 0, totalPending: 0, lastVisitDate: null };
      aggByCustomer.set(cid, entry);
    }
    entry.visitCount += 1;
    entry.totalBilled += Number(v.final_amount || 0);
    entry.totalSpent += Number(v.amount_received || 0);
    entry.totalPending += Number(v.remaining_balance || 0);
    if (!entry.lastVisitDate || String(v.visit_date) > entry.lastVisitDate) {
      entry.lastVisitDate = v.visit_date;
    }
  }

  const customers = stripIds(customersRaw)
    .map((c) => {
      const stats = aggByCustomer.get(c.id) || {
        visitCount: 0,
        totalBilled: 0,
        totalSpent: 0,
        totalPending: 0,
        lastVisitDate: null,
      };
      return {
        ...c,
        visitCount: stats.visitCount,
        totalBilled: roundMoney(stats.totalBilled),
        totalSpent: roundMoney(stats.totalSpent),
        totalPending: roundMoney(stats.totalPending),
        lastVisitDate: stats.lastVisitDate,
      };
    })
    .sort((a, b) => {
      const aSort = String(a.lastVisitDate || a.created_at || '');
      const bSort = String(b.lastVisitDate || b.created_at || '');
      if (bSort !== aSort) return bSort.localeCompare(aSort);
      return String(a.name).localeCompare(String(b.name));
    });

  res.json({ customers });
});

router.get('/:id/history', async (req, res) => {
  const id = Number(req.params.id);
  const db = await getDb();
  const customer = stripId(await db.collection('customers').findOne({ id }));
  if (!customer) {
    return res.status(404).json({ error: 'Customer not found.' });
  }

  const visits = stripIds(
    await db
      .collection('visits')
      .find({ customer_id: id })
      .sort({ visit_date: -1, visit_time: -1, id: -1 })
      .toArray()
  );

  let hydratedVisits = [];
  const serviceCounts = new Map();

  if (visits.length > 0) {
    const visitIds = visits.map((v) => v.id);
    const [svcRows, payRows] = await Promise.all([
      db.collection('visit_services').find({ visit_id: { $in: visitIds } }).sort({ id: 1 }).toArray(),
      db.collection('payments').find({ visit_id: { $in: visitIds } }).sort({ id: 1 }).toArray(),
    ]);

    const svcByVisit = new Map();
    for (const s of stripIds(svcRows)) {
      if (!svcByVisit.has(s.visit_id)) svcByVisit.set(s.visit_id, []);
      svcByVisit.get(s.visit_id).push(s);
      serviceCounts.set(s.service_name, (serviceCounts.get(s.service_name) || 0) + (s.quantity || 1));
    }

    const payByVisit = new Map();
    for (const p of stripIds(payRows)) {
      if (!payByVisit.has(p.visit_id)) payByVisit.set(p.visit_id, []);
      payByVisit.get(p.visit_id).push(p);
    }

    hydratedVisits = visits.map((v) => ({
      ...v,
      services: svcByVisit.get(v.id) || [],
      payments: payByVisit.get(v.id) || [],
    }));
  }

  const totalBilled = visits.reduce((sum, v) => sum + Number(v.final_amount || 0), 0);
  const totalSpent = visits.reduce((sum, v) => sum + Number(v.amount_received || 0), 0);
  const totalPending = visits.reduce((sum, v) => sum + Number(v.remaining_balance || 0), 0);
  const lastVisitDate = visits.length > 0 ? visits[0].visit_date : null;

  const favoriteServices = Array.from(serviceCounts.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);

  res.json({
    customer,
    stats: {
      totalVisits: visits.length,
      totalBilled: roundMoney(totalBilled),
      totalSpent: roundMoney(totalSpent),
      totalPending: roundMoney(totalPending),
      lastVisitDate,
      favoriteServices,
    },
    visits: hydratedVisits,
  });
});

export default router;
