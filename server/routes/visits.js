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

const VALID_METHODS = new Set(['Cash', 'UPI', 'Card']);
const VALID_STATUSES = new Set(['Paid', 'Partially Paid', 'Unpaid']);

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function roundMoney(val) {
  return Math.round((Number(val || 0) + Number.EPSILON) * 100) / 100;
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

async function hydrateVisits(db, visits) {
  if (visits.length === 0) return [];
  const visitIds = visits.map((v) => v.id);

  const [serviceRows, paymentRows] = await Promise.all([
    db.collection('visit_services').find({ visit_id: { $in: visitIds } }).sort({ id: 1 }).toArray(),
    db.collection('payments').find({ visit_id: { $in: visitIds } }).sort({ id: 1 }).toArray(),
  ]);

  const svcByVisit = new Map();
  for (const row of stripIds(serviceRows)) {
    if (!svcByVisit.has(row.visit_id)) svcByVisit.set(row.visit_id, []);
    svcByVisit.get(row.visit_id).push(row);
  }

  const payByVisit = new Map();
  for (const row of stripIds(paymentRows)) {
    if (!payByVisit.has(row.visit_id)) payByVisit.set(row.visit_id, []);
    payByVisit.get(row.visit_id).push(row);
  }

  return stripIds(visits).map((v) => ({
    ...v,
    services: svcByVisit.get(v.id) || [],
    payments: payByVisit.get(v.id) || [],
  }));
}

export async function getDailySummaryData(db, targetDate) {
  const date = targetDate || formatLocalDate();

  const [rawVisits, rawExpenses] = await Promise.all([
    db.collection('visits').find({ visit_date: date }).sort({ visit_time: 1, entry_number: 1 }).toArray(),
    db.collection('expenses').find({ expense_date: date }).sort({ id: -1 }).toArray(),
  ]);

  let totalGrossSales = 0;
  let totalDiscounts = 0;
  let totalSales = 0;
  let totalCashReceived = 0;
  let totalUpiReceived = 0;
  let totalCardReceived = 0;
  let totalAmountReceived = 0;
  let totalPending = 0;

  for (const v of rawVisits) {
    totalGrossSales += Number(v.subtotal || 0);
    totalDiscounts += Number(v.discount || 0);
    totalSales += Number(v.final_amount || 0);
    const received = Number(v.amount_received || 0);
    totalAmountReceived += received;
    if (v.payment_method === 'Cash') totalCashReceived += received;
    else if (v.payment_method === 'UPI') totalUpiReceived += received;
    else if (v.payment_method === 'Card') totalCardReceived += received;
    totalPending += Number(v.remaining_balance || 0);
  }

  const totalExpenses = roundMoney(
    rawExpenses.reduce((sum, e) => sum + Number(e.amount || 0), 0)
  );
  const roundedReceived = roundMoney(totalAmountReceived);
  const netProfit = roundMoney(roundedReceived - totalExpenses);

  return {
    date,
    summary: {
      totalCustomers: rawVisits.length,
      totalGrossSales: roundMoney(totalGrossSales),
      totalDiscounts: roundMoney(totalDiscounts),
      totalSales: roundMoney(totalSales),
      totalCashReceived: roundMoney(totalCashReceived),
      totalUpiReceived: roundMoney(totalUpiReceived),
      totalCardReceived: roundMoney(totalCardReceived),
      totalAmountReceived: roundedReceived,
      totalPending: roundMoney(totalPending),
      totalExpenses,
      netProfit,
    },
    visits: await hydrateVisits(db, rawVisits),
    expenses: stripIds(rawExpenses),
  };
}

async function upsertCustomerForVisit(db, name, mobile) {
  if (mobile) {
    const existing = await db.collection('customers').findOne({ mobile });
    if (existing) {
      await db.collection('customers').updateOne(
        { id: existing.id },
        { $set: { name, updated_at: formatLocalDateTime() } }
      );
      return existing.id;
    }
  } else {
    const existingByName = await db.collection('customers').findOne({
      name: { $regex: `^${escapeRegex(name)}$`, $options: 'i' },
      mobile: '',
    });
    if (existingByName) return existingByName.id;
  }

  const id = await getNextSequence(db, 'customers');
  const now = formatLocalDateTime();
  await db.collection('customers').insertOne({
    id,
    name,
    mobile,
    notes: '',
    is_sample: 0,
    created_at: now,
    updated_at: now,
  });
  return id;
}

async function replaceVisitLineItems(db, visitId, services) {
  await db.collection('visit_services').deleteMany({ visit_id: visitId });

  for (const item of services) {
    let svcId = item.serviceId;
    if (!svcId && item.saveToCatalog) {
      const existingSvc = await db.collection('services').findOne({
        name: { $regex: `^${escapeRegex(item.serviceName)}$`, $options: 'i' },
      });
      if (existingSvc) {
        svcId = existingSvc.id;
      } else {
        svcId = await getNextSequence(db, 'services');
        await db.collection('services').insertOne({
          id: svcId,
          name: item.serviceName,
          category: item.category,
          price: item.price,
          is_active: 1,
          is_sample: 0,
          created_at: formatLocalDateTime(),
        });
      }
    }

    const lineId = await getNextSequence(db, 'visit_services');
    await db.collection('visit_services').insertOne({
      id: lineId,
      visit_id: visitId,
      service_id: svcId,
      service_name: item.serviceName,
      price: item.price,
      quantity: item.quantity,
    });
  }
}

router.get('/summary', async (req, res) => {
  const date = req.query.date ? String(req.query.date) : formatLocalDate();
  const db = await getDb();
  res.json(await getDailySummaryData(db, date));
});

router.get('/', async (req, res) => {
  const db = await getDb();
  const { date, all, search, paymentMethod, paymentStatus } = req.query;

  const filter = {};
  if (all !== 'true') {
    filter.visit_date = date ? String(date) : formatLocalDate();
  }
  if (paymentMethod && paymentMethod !== 'All') {
    filter.payment_method = String(paymentMethod);
  }
  if (paymentStatus && paymentStatus !== 'All') {
    filter.payment_status = String(paymentStatus);
  }

  if (search && String(search).trim()) {
    const rawSearch = String(search).trim();
    const qRegex = { $regex: escapeRegex(rawSearch), $options: 'i' };
    const matchingLineVisitIds = await db
      .collection('visit_services')
      .distinct('visit_id', { service_name: qRegex });

    const orClauses = [
      { customer_name: qRegex },
      { customer_mobile: qRegex },
      { notes: qRegex },
    ];
    if (/^\d+$/.test(rawSearch)) {
      orClauses.push({ entry_number: Number(rawSearch) });
    }
    if (matchingLineVisitIds.length > 0) {
      orClauses.push({ id: { $in: matchingLineVisitIds } });
    }
    filter.$or = orClauses;
  }

  const visits = await db
    .collection('visits')
    .find(filter)
    .sort({ visit_date: -1, visit_time: -1, entry_number: -1 })
    .toArray();

  res.json({ visits: await hydrateVisits(db, visits) });
});

router.get('/:id', async (req, res) => {
  const id = Number(req.params.id);
  const db = await getDb();
  const visit = await db.collection('visits').findOne({ id });
  if (!visit) {
    return res.status(404).json({ error: 'Customer entry not found.' });
  }
  const [hydrated] = await hydrateVisits(db, [visit]);
  res.json({ visit: hydrated });
});

router.post('/', async (req, res) => {
  const parsed = validateAndComputeVisit(req.body || {});
  if (parsed.error) {
    return res.status(400).json({ error: parsed.error });
  }

  const v = parsed.data;
  const db = await getDb();

  const customerId = await upsertCustomerForVisit(db, v.customerName, v.customerMobile);
  const visitId = await getNextSequence(db, 'visits');
  const entryNumber = await getNextSequence(db, 'entry_number');
  const now = formatLocalDateTime();

  const visitDoc = {
    id: visitId,
    entry_number: entryNumber,
    customer_id: customerId,
    customer_name: v.customerName,
    customer_mobile: v.customerMobile,
    visit_date: v.visitDate,
    visit_time: v.visitTime,
    subtotal: v.subtotal,
    discount: v.discount,
    final_amount: v.finalAmount,
    payment_method: v.paymentMethod,
    payment_status: v.paymentStatus,
    amount_received: v.amountReceived,
    remaining_balance: v.remainingBalance,
    notes: v.notes,
    is_sample: 0,
    created_at: now,
    updated_at: now,
  };

  await db.collection('visits').insertOne(visitDoc);
  await replaceVisitLineItems(db, visitId, v.services);

  if (v.amountReceived > 0) {
    const payId = await getNextSequence(db, 'payments');
    await db.collection('payments').insertOne({
      id: payId,
      visit_id: visitId,
      amount: v.amountReceived,
      payment_method: v.paymentMethod,
      payment_date: v.visitDate,
      note: 'Initial entry payment',
      is_sample: 0,
      created_at: now,
    });
  }

  const [hydrated] = await hydrateVisits(db, [visitDoc]);
  res.status(201).json({ visit: hydrated });
});

router.put('/:id', async (req, res) => {
  const id = Number(req.params.id);
  const db = await getDb();
  const existing = await db.collection('visits').findOne({ id });
  if (!existing) {
    return res.status(404).json({ error: 'Customer entry not found.' });
  }

  const parsed = validateAndComputeVisit(req.body || {});
  if (parsed.error) {
    return res.status(400).json({ error: parsed.error });
  }

  const v = parsed.data;
  const customerId = await upsertCustomerForVisit(db, v.customerName, v.customerMobile);
  const now = formatLocalDateTime();

  await db.collection('visits').updateOne(
    { id },
    {
      $set: {
        customer_id: customerId,
        customer_name: v.customerName,
        customer_mobile: v.customerMobile,
        visit_date: v.visitDate,
        visit_time: v.visitTime,
        subtotal: v.subtotal,
        discount: v.discount,
        final_amount: v.finalAmount,
        payment_method: v.paymentMethod,
        payment_status: v.paymentStatus,
        amount_received: v.amountReceived,
        remaining_balance: v.remainingBalance,
        notes: v.notes,
        is_sample: 0,
        updated_at: now,
      },
    }
  );

  await replaceVisitLineItems(db, id, v.services);
  await db.collection('payments').deleteMany({ visit_id: id });
  if (v.amountReceived > 0) {
    const payId = await getNextSequence(db, 'payments');
    await db.collection('payments').insertOne({
      id: payId,
      visit_id: id,
      amount: v.amountReceived,
      payment_method: v.paymentMethod,
      payment_date: v.visitDate,
      note: 'Updated visit payment',
      is_sample: 0,
      created_at: now,
    });
  }

  const updated = await db.collection('visits').findOne({ id });
  const [hydrated] = await hydrateVisits(db, [updated]);
  res.json({ visit: hydrated });
});

router.post('/:id/collect-payment', async (req, res) => {
  const id = Number(req.params.id);
  const { amount, paymentMethod, note = 'Pending balance collected' } = req.body || {};
  const db = await getDb();
  const visit = await db.collection('visits').findOne({ id });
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
  const now = formatLocalDateTime();

  await db.collection('visits').updateOne(
    { id },
    {
      $set: {
        amount_received: nextReceived,
        remaining_balance: nextRemaining,
        payment_status: nextStatus,
        payment_method: method,
        updated_at: now,
      },
    }
  );

  const payId = await getNextSequence(db, 'payments');
  await db.collection('payments').insertOne({
    id: payId,
    visit_id: id,
    amount: payAmount,
    payment_method: method,
    payment_date: formatLocalDate(),
    note: String(note || 'Balance collected').trim(),
    is_sample: 0,
    created_at: now,
  });

  const updated = await db.collection('visits').findOne({ id });
  const [hydrated] = await hydrateVisits(db, [updated]);
  res.json({ visit: hydrated });
});

router.delete('/:id', async (req, res) => {
  const id = Number(req.params.id);
  const db = await getDb();
  const existing = await db.collection('visits').findOne({ id });
  if (!existing) {
    return res.status(404).json({ error: 'Customer entry not found.' });
  }

  await Promise.all([
    db.collection('visit_services').deleteMany({ visit_id: id }),
    db.collection('payments').deleteMany({ visit_id: id }),
    db.collection('visits').deleteOne({ id }),
  ]);

  res.json({ ok: true, deletedId: id });
});

export default router;
