import { Router } from 'express';
import { formatLocalDate, getDb } from '../db.js';

const router = Router();

const VALID_METHODS = new Set(['Cash', 'UPI', 'Card']);
const VALID_STATUSES = new Set(['Paid', 'Partially Paid', 'Unpaid']);

function roundMoney(val) {
  return Math.round((Number(val) + Number.EPSILON) * 100) / 100;
}

function validateAndComputeVisit(body) {
  const customerName = String(body.customerName || '').trim();
  const customerMobile = String(body.customerMobile || '').trim();
  const visitDate = String(body.visitDate || formatLocalDate()).trim();
  const visitTime = String(body.visitTime || '12:00').trim();
  const paymentMethod = String(body.paymentMethod || 'Cash').trim();
  const paymentStatusInput = String(body.paymentStatus || 'Paid').trim();
  const notes = String(body.notes || '').trim();
  const rawServices = Array.isArray(body.services) ? body.services : [];

  if (!customerName) {
    return { error: 'Customer name is required.' };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(visitDate)) {
    return { error: 'Valid visit date (YYYY-MM-DD) is required.' };
  }
  if (!VALID_METHODS.has(paymentMethod)) {
    return { error: 'Payment method must be Cash, UPI, or Card.' };
  }
  if (!VALID_STATUSES.has(paymentStatusInput)) {
    return { error: 'Payment status must be Paid, Partially Paid, or Unpaid.' };
  }
  if (rawServices.length === 0) {
    return { error: 'Please select at least one service.' };
  }

  const normalizedServices = [];
  let subtotal = 0;
  for (const item of rawServices) {
    const svcName = String(item.serviceName || item.name || '').trim();
    const price = Number(item.price);
    const quantity = Math.max(1, Math.floor(Number(item.quantity || 1)));
    const serviceId = item.serviceId ? Number(item.serviceId) : null;
    const saveToCatalog = Boolean(item.saveToCatalog);
    const category = String(item.category || 'Other').trim();

    if (!svcName) {
      return { error: 'Every selected service must have a name.' };
    }
    if (!Number.isFinite(price) || price < 0) {
      return { error: `Invalid price for service "${svcName}".` };
    }

    const cleanPrice = roundMoney(price);
    subtotal += cleanPrice * quantity;
    normalizedServices.push({
      serviceId,
      serviceName: svcName,
      price: cleanPrice,
      quantity,
      saveToCatalog,
      category,
    });
  }

  subtotal = roundMoney(subtotal);
  const rawDiscount = Number(body.discount || 0);
  if (!Number.isFinite(rawDiscount) || rawDiscount < 0) {
    return { error: 'Discount cannot be negative.' };
  }
  const discount = roundMoney(Math.min(rawDiscount, subtotal));
  const finalAmount = roundMoney(Math.max(0, subtotal - discount));

  let amountReceived = 0;
  let paymentStatus = paymentStatusInput;

  if (paymentStatusInput === 'Paid') {
    amountReceived = finalAmount;
  } else if (paymentStatusInput === 'Unpaid') {
    amountReceived = 0;
  } else {
    const parsedReceived = Number(body.amountReceived ?? 0);
    if (!Number.isFinite(parsedReceived) || parsedReceived < 0 || parsedReceived > finalAmount) {
      return {
        error: `Amount received must be between ₹0 and ₹${finalAmount}.`,
      };
    }
    amountReceived = roundMoney(parsedReceived);
    if (amountReceived === finalAmount && finalAmount > 0) {
      paymentStatus = 'Paid';
    } else if (amountReceived === 0 && finalAmount > 0) {
      paymentStatus = 'Unpaid';
    }
  }

  const remainingBalance = roundMoney(Math.max(0, finalAmount - amountReceived));

  return {
    data: {
      customerName,
      customerMobile,
      visitDate,
      visitTime,
      subtotal,
      discount,
      finalAmount,
      paymentMethod,
      paymentStatus,
      amountReceived,
      remainingBalance,
      notes,
      services: normalizedServices,
    },
  };
}

function hydrateVisits(db, visits) {
  if (visits.length === 0) return [];
  const visitIds = visits.map((v) => v.id);
  const placeholders = visitIds.map(() => '?').join(',');

  const serviceRows = db
    .prepare(`SELECT * FROM visit_services WHERE visit_id IN (${placeholders}) ORDER BY id ASC`)
    .all(...visitIds);
  const paymentRows = db
    .prepare(`SELECT * FROM payments WHERE visit_id IN (${placeholders}) ORDER BY id ASC`)
    .all(...visitIds);

  const svcByVisit = new Map();
  for (const row of serviceRows) {
    if (!svcByVisit.has(row.visit_id)) svcByVisit.set(row.visit_id, []);
    svcByVisit.get(row.visit_id).push(row);
  }

  const payByVisit = new Map();
  for (const row of paymentRows) {
    if (!payByVisit.has(row.visit_id)) payByVisit.set(row.visit_id, []);
    payByVisit.get(row.visit_id).push(row);
  }

  return visits.map((v) => ({
    ...v,
    services: svcByVisit.get(v.id) || [],
    payments: payByVisit.get(v.id) || [],
  }));
}

export function getDailySummaryData(db, targetDate) {
  const date = targetDate || formatLocalDate();

  const agg = db
    .prepare(
      `SELECT
        COUNT(*) AS totalCustomers,
        COALESCE(SUM(subtotal), 0) AS totalGrossSales,
        COALESCE(SUM(discount), 0) AS totalDiscounts,
        COALESCE(SUM(final_amount), 0) AS totalSales,
        COALESCE(SUM(CASE WHEN payment_method = 'Cash' THEN amount_received ELSE 0 END), 0) AS totalCashReceived,
        COALESCE(SUM(CASE WHEN payment_method = 'UPI' THEN amount_received ELSE 0 END), 0) AS totalUpiReceived,
        COALESCE(SUM(CASE WHEN payment_method = 'Card' THEN amount_received ELSE 0 END), 0) AS totalCardReceived,
        COALESCE(SUM(amount_received), 0) AS totalAmountReceived,
        COALESCE(SUM(remaining_balance), 0) AS totalPending
      FROM visits
      WHERE visit_date = ?`
    )
    .get(date);

  const expAgg = db
    .prepare('SELECT COALESCE(SUM(amount), 0) AS totalExpenses FROM expenses WHERE expense_date = ?')
    .get(date);

  const totalAmountReceived = roundMoney(agg.totalAmountReceived);
  const totalExpenses = roundMoney(expAgg.totalExpenses);
  const netProfit = roundMoney(totalAmountReceived - totalExpenses);

  const visits = hydrateVisits(
    db,
    db
      .prepare('SELECT * FROM visits WHERE visit_date = ? ORDER BY visit_time ASC, entry_number ASC')
      .all(date)
  );
  const expenses = db
    .prepare('SELECT * FROM expenses WHERE expense_date = ? ORDER BY id DESC')
    .all(date);

  return {
    date,
    summary: {
      totalCustomers: Number(agg.totalCustomers || 0),
      totalGrossSales: roundMoney(agg.totalGrossSales),
      totalDiscounts: roundMoney(agg.totalDiscounts),
      totalSales: roundMoney(agg.totalSales),
      totalCashReceived: roundMoney(agg.totalCashReceived),
      totalUpiReceived: roundMoney(agg.totalUpiReceived),
      totalCardReceived: roundMoney(agg.totalCardReceived),
      totalAmountReceived,
      totalPending: roundMoney(agg.totalPending),
      totalExpenses,
      netProfit,
    },
    visits,
    expenses,
  };
}

function upsertCustomerForVisit(db, name, mobile) {
  if (mobile) {
    const existing = db.prepare('SELECT * FROM customers WHERE mobile = ?').get(mobile);
    if (existing) {
      db.prepare("UPDATE customers SET name = ?, updated_at = datetime('now', 'localtime') WHERE id = ?").run(
        name,
        existing.id
      );
      return existing.id;
    }
  }
  const existingByName = !mobile
    ? db.prepare("SELECT * FROM customers WHERE LOWER(name) = LOWER(?) AND mobile = ''").get(name)
    : null;
  if (existingByName) return existingByName.id;

  const res = db
    .prepare('INSERT INTO customers (name, mobile, notes, is_sample) VALUES (?, ?, ?, 0)')
    .run(name, mobile, '');
  return Number(res.lastInsertRowid);
}

router.get('/summary', (req, res) => {
  const date = req.query.date ? String(req.query.date) : formatLocalDate();
  const db = getDb();
  res.json(getDailySummaryData(db, date));
});

router.get('/', (req, res) => {
  const db = getDb();
  const { date, all, search, paymentMethod, paymentStatus } = req.query;

  const conditions = [];
  const params = [];

  if (all !== 'true') {
    const targetDate = date ? String(date) : formatLocalDate();
    conditions.push('v.visit_date = ?');
    params.push(targetDate);
  }

  if (paymentMethod && paymentMethod !== 'All') {
    conditions.push('v.payment_method = ?');
    params.push(String(paymentMethod));
  }

  if (paymentStatus && paymentStatus !== 'All') {
    conditions.push('v.payment_status = ?');
    params.push(String(paymentStatus));
  }

  if (search && String(search).trim()) {
    const q = `%${String(search).trim().toLowerCase()}%`;
    conditions.push(`(
      LOWER(v.customer_name) LIKE ? OR
      LOWER(v.customer_mobile) LIKE ? OR
      CAST(v.entry_number AS TEXT) LIKE ? OR
      LOWER(v.notes) LIKE ? OR
      EXISTS (
        SELECT 1 FROM visit_services vs
        WHERE vs.visit_id = v.id AND LOWER(vs.service_name) LIKE ?
      )
    )`);
    params.push(q, q, q, q, q);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const visits = db
    .prepare(`SELECT v.* FROM visits v ${whereClause} ORDER BY v.visit_date DESC, v.visit_time DESC, v.entry_number DESC`)
    .all(...params);

  res.json({ visits: hydrateVisits(db, visits) });
});

router.get('/:id', (req, res) => {
  const id = Number(req.params.id);
  const db = getDb();
  const visit = db.prepare('SELECT * FROM visits WHERE id = ?').get(id);
  if (!visit) {
    return res.status(404).json({ error: 'Customer entry not found.' });
  }
  const [hydrated] = hydrateVisits(db, [visit]);
  res.json({ visit: hydrated });
});

router.post('/', (req, res) => {
  const parsed = validateAndComputeVisit(req.body || {});
  if (parsed.error) {
    return res.status(400).json({ error: parsed.error });
  }

  const v = parsed.data;
  const db = getDb();

  db.exec('BEGIN');
  try {
    const customerId = upsertCustomerForVisit(db, v.customerName, v.customerMobile);
    const nextEntry =
      (db.prepare('SELECT COALESCE(MAX(entry_number), 100) AS max_no FROM visits').get().max_no) + 1;

    const visitRes = db
      .prepare(
        `INSERT INTO visits (
          entry_number, customer_id, customer_name, customer_mobile,
          visit_date, visit_time, subtotal, discount, final_amount,
          payment_method, payment_status, amount_received, remaining_balance, notes, is_sample
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`
      )
      .run(
        nextEntry,
        customerId,
        v.customerName,
        v.customerMobile,
        v.visitDate,
        v.visitTime,
        v.subtotal,
        v.discount,
        v.finalAmount,
        v.paymentMethod,
        v.paymentStatus,
        v.amountReceived,
        v.remainingBalance,
        v.notes
      );
    const visitId = Number(visitRes.lastInsertRowid);

    const insertSvc = db.prepare(
      'INSERT INTO visit_services (visit_id, service_id, service_name, price, quantity) VALUES (?, ?, ?, ?, ?)'
    );
    const upsertCatalog = db.prepare(
      'INSERT INTO services (name, category, price, is_active, is_sample) VALUES (?, ?, ?, 1, 0)'
    );

    for (const item of v.services) {
      let svcId = item.serviceId;
      if (!svcId && item.saveToCatalog) {
        const existingSvc = db
          .prepare('SELECT id FROM services WHERE LOWER(name) = LOWER(?)')
          .get(item.serviceName);
        if (existingSvc) {
          svcId = existingSvc.id;
        } else {
          const catRes = upsertCatalog.run(item.serviceName, item.category, item.price);
          svcId = Number(catRes.lastInsertRowid);
        }
      }
      insertSvc.run(visitId, svcId, item.serviceName, item.price, item.quantity);
    }

    if (v.amountReceived > 0) {
      db.prepare(
        'INSERT INTO payments (visit_id, amount, payment_method, payment_date, note, is_sample) VALUES (?, ?, ?, ?, ?, 0)'
      ).run(visitId, v.amountReceived, v.paymentMethod, v.visitDate, 'Initial entry payment');
    }

    db.exec('COMMIT');

    const created = db.prepare('SELECT * FROM visits WHERE id = ?').get(visitId);
    const [hydrated] = hydrateVisits(db, [created]);
    res.status(201).json({ visit: hydrated });
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(500).json({ error: err.message || 'Failed to save customer entry.' });
  }
});

router.put('/:id', (req, res) => {
  const id = Number(req.params.id);
  const db = getDb();
  const existing = db.prepare('SELECT * FROM visits WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Customer entry not found.' });
  }

  const parsed = validateAndComputeVisit(req.body || {});
  if (parsed.error) {
    return res.status(400).json({ error: parsed.error });
  }

  const v = parsed.data;

  db.exec('BEGIN');
  try {
    const customerId = upsertCustomerForVisit(db, v.customerName, v.customerMobile);

    db.prepare(
      `UPDATE visits SET
        customer_id = ?, customer_name = ?, customer_mobile = ?,
        visit_date = ?, visit_time = ?, subtotal = ?, discount = ?, final_amount = ?,
        payment_method = ?, payment_status = ?, amount_received = ?, remaining_balance = ?,
        notes = ?, is_sample = 0, updated_at = datetime('now', 'localtime')
      WHERE id = ?`
    ).run(
      customerId,
      v.customerName,
      v.customerMobile,
      v.visitDate,
      v.visitTime,
      v.subtotal,
      v.discount,
      v.finalAmount,
      v.paymentMethod,
      v.paymentStatus,
      v.amountReceived,
      v.remainingBalance,
      v.notes,
      id
    );

    // Replace line items cleanly so edits never duplicate services
    db.prepare('DELETE FROM visit_services WHERE visit_id = ?').run(id);
    const insertSvc = db.prepare(
      'INSERT INTO visit_services (visit_id, service_id, service_name, price, quantity) VALUES (?, ?, ?, ?, ?)'
    );
    const upsertCatalog = db.prepare(
      'INSERT INTO services (name, category, price, is_active, is_sample) VALUES (?, ?, ?, 1, 0)'
    );

    for (const item of v.services) {
      let svcId = item.serviceId;
      if (!svcId && item.saveToCatalog) {
        const existingSvc = db
          .prepare('SELECT id FROM services WHERE LOWER(name) = LOWER(?)')
          .get(item.serviceName);
        if (existingSvc) {
          svcId = existingSvc.id;
        } else {
          const catRes = upsertCatalog.run(item.serviceName, item.category, item.price);
          svcId = Number(catRes.lastInsertRowid);
        }
      }
      insertSvc.run(id, svcId, item.serviceName, item.price, item.quantity);
    }

    // Replace payment ledger cleanly on edit to guarantee zero duplicate calculations
    db.prepare('DELETE FROM payments WHERE visit_id = ?').run(id);
    if (v.amountReceived > 0) {
      db.prepare(
        'INSERT INTO payments (visit_id, amount, payment_method, payment_date, note, is_sample) VALUES (?, ?, ?, ?, ?, 0)'
      ).run(id, v.amountReceived, v.paymentMethod, v.visitDate, 'Updated visit payment');
    }

    db.exec('COMMIT');

    const updated = db.prepare('SELECT * FROM visits WHERE id = ?').get(id);
    const [hydrated] = hydrateVisits(db, [updated]);
    res.json({ visit: hydrated });
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(500).json({ error: err.message || 'Failed to update customer entry.' });
  }
});

router.post('/:id/collect-payment', (req, res) => {
  const id = Number(req.params.id);
  const { amount, paymentMethod, note = 'Pending balance collected' } = req.body || {};
  const db = getDb();
  const visit = db.prepare('SELECT * FROM visits WHERE id = ?').get(id);
  if (!visit) {
    return res.status(404).json({ error: 'Customer entry not found.' });
  }

  const payAmount = roundMoney(Number(amount));
  if (!Number.isFinite(payAmount) || payAmount <= 0) {
    return res.status(400).json({ error: 'Payment amount must be greater than ₹0.' });
  }
  if (payAmount > visit.remaining_balance) {
    return res.status(400).json({
      error: `Payment cannot exceed remaining balance of ₹${visit.remaining_balance}.`,
    });
  }

  const method = VALID_METHODS.has(paymentMethod) ? paymentMethod : visit.payment_method;
  const nextReceived = roundMoney(visit.amount_received + payAmount);
  const nextRemaining = roundMoney(Math.max(0, visit.final_amount - nextReceived));
  const nextStatus = nextRemaining === 0 ? 'Paid' : 'Partially Paid';

  db.exec('BEGIN');
  try {
    db.prepare(
      `UPDATE visits SET
        amount_received = ?, remaining_balance = ?, payment_status = ?,
        payment_method = ?, updated_at = datetime('now', 'localtime')
      WHERE id = ?`
    ).run(nextReceived, nextRemaining, nextStatus, method, id);

    db.prepare(
      'INSERT INTO payments (visit_id, amount, payment_method, payment_date, note, is_sample) VALUES (?, ?, ?, ?, ?, 0)'
    ).run(id, payAmount, method, formatLocalDate(), String(note || 'Balance collected').trim());

    db.exec('COMMIT');
    const updated = db.prepare('SELECT * FROM visits WHERE id = ?').get(id);
    const [hydrated] = hydrateVisits(db, [updated]);
    res.json({ visit: hydrated });
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(500).json({ error: err.message || 'Failed to collect payment.' });
  }
});

router.delete('/:id', (req, res) => {
  const id = Number(req.params.id);
  const db = getDb();
  const existing = db.prepare('SELECT * FROM visits WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Customer entry not found.' });
  }

  db.prepare('DELETE FROM visits WHERE id = ?').run(id);
  res.json({ ok: true, deletedId: id });
});

export default router;
