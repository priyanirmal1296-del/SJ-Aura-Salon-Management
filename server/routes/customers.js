import { Router } from 'express';
import { getDb } from '../db.js';

const router = Router();

router.get('/', (req, res) => {
  const db = getDb();
  const search = String(req.query.search || '').trim().toLowerCase();

  let whereClause = '';
  const params = [];
  if (search) {
    whereClause = 'WHERE LOWER(c.name) LIKE ? OR LOWER(c.mobile) LIKE ?';
    params.push(`%${search}%`, `%${search}%`);
  }

  const customers = db
    .prepare(
      `SELECT
        c.*,
        COUNT(v.id) AS visitCount,
        COALESCE(SUM(v.final_amount), 0) AS totalBilled,
        COALESCE(SUM(v.amount_received), 0) AS totalSpent,
        COALESCE(SUM(v.remaining_balance), 0) AS totalPending,
        MAX(v.visit_date) AS lastVisitDate
      FROM customers c
      LEFT JOIN visits v ON v.customer_id = c.id
      ${whereClause}
      GROUP BY c.id
      ORDER BY COALESCE(MAX(v.visit_date), c.created_at) DESC, c.name ASC`
    )
    .all(...params);

  res.json({ customers });
});

router.get('/:id/history', (req, res) => {
  const id = Number(req.params.id);
  const db = getDb();
  const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(id);
  if (!customer) {
    return res.status(404).json({ error: 'Customer not found.' });
  }

  const visits = db
    .prepare('SELECT * FROM visits WHERE customer_id = ? ORDER BY visit_date DESC, visit_time DESC, id DESC')
    .all(id);

  let hydratedVisits = [];
  const serviceCounts = new Map();

  if (visits.length > 0) {
    const visitIds = visits.map((v) => v.id);
    const placeholders = visitIds.map(() => '?').join(',');
    const svcRows = db
      .prepare(`SELECT * FROM visit_services WHERE visit_id IN (${placeholders}) ORDER BY id ASC`)
      .all(...visitIds);
    const payRows = db
      .prepare(`SELECT * FROM payments WHERE visit_id IN (${placeholders}) ORDER BY id ASC`)
      .all(...visitIds);

    const svcByVisit = new Map();
    for (const s of svcRows) {
      if (!svcByVisit.has(s.visit_id)) svcByVisit.set(s.visit_id, []);
      svcByVisit.get(s.visit_id).push(s);
      serviceCounts.set(s.service_name, (serviceCounts.get(s.service_name) || 0) + (s.quantity || 1));
    }

    const payByVisit = new Map();
    for (const p of payRows) {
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
      totalBilled: Math.round(totalBilled * 100) / 100,
      totalSpent: Math.round(totalSpent * 100) / 100,
      totalPending: Math.round(totalPending * 100) / 100,
      lastVisitDate,
      favoriteServices,
    },
    visits: hydratedVisits,
  });
});

export default router;
