import 'dotenv/config';
import { MongoClient } from 'mongodb';
import { hashPassword } from './auth.js';

export function formatLocalDate(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatLocalDateTime(date = new Date()) {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${formatLocalDate(date)} ${hh}:${mm}:${ss}`;
}

export function shiftLocalDate(daysOffset) {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return formatLocalDate(d);
}

export function stripId(doc) {
  if (!doc) return null;
  const { _id, ...rest } = doc;
  return rest;
}

export function stripIds(docs = []) {
  return docs.map(stripId);
}

const DEFAULT_SERVICES = [
  { name: 'Haircut', category: 'Hair', price: 350 },
  { name: 'Hair Spa', category: 'Hair', price: 1200 },
  { name: 'Hair Wash', category: 'Hair', price: 250 },
  { name: 'Hair Colour', category: 'Hair', price: 2500 },
  { name: 'Hair Straightening', category: 'Hair', price: 4500 },
  { name: 'Facial', category: 'Skin', price: 1500 },
  { name: 'Cleanup', category: 'Skin', price: 800 },
  { name: 'Waxing', category: 'Body & Care', price: 600 },
  { name: 'Threading', category: 'Face', price: 100 },
  { name: 'Manicure', category: 'Nails', price: 700 },
  { name: 'Pedicure', category: 'Nails', price: 900 },
  { name: 'Nail Art', category: 'Nails', price: 1100 },
  { name: 'Makeup', category: 'Makeup', price: 3500 },
  { name: 'Other Services', category: 'Other', price: 500 },
];

const cachedConnections = new Map();

export async function getNextSequence(db, name) {
  const res = await db.collection('counters').findOneAndUpdate(
    { _id: name },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: 'after' }
  );
  return Number(res.seq);
}

async function ensureCounterBase(db, name, minVal) {
  const existing = await db.collection('counters').findOne({ _id: name });
  if (!existing) {
    await db.collection('counters').insertOne({ _id: name, seq: minVal });
  } else if (Number(existing.seq) < minVal) {
    await db.collection('counters').updateOne({ _id: name }, { $set: { seq: minVal } });
  }
}

export async function getDb() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('MONGODB_URI is not configured. Add it to .env or environment variables.');
  }

  const dbName = process.env.MONGODB_DB_NAME || 'sj_aura';
  const cacheKey = `${uri}::${dbName}`;

  if (!cachedConnections.has(cacheKey)) {
    const promise = (async () => {
      const client = new MongoClient(uri, {
        serverSelectionTimeoutMS: 10000,
      });
      await client.connect();
      const db = client.db(dbName);
      await initSchema(db);
      await ensureDefaults(db);
      return { client, db };
    })().catch((err) => {
      cachedConnections.delete(cacheKey);
      throw err;
    });

    cachedConnections.set(cacheKey, promise);
  }

  const { db } = await cachedConnections.get(cacheKey);
  return db;
}

export async function closeDb() {
  for (const [, promise] of cachedConnections) {
    try {
      const { client } = await promise;
      await client.close();
    } catch {
      // Ignore close errors during test teardown.
    }
  }
  cachedConnections.clear();
}

async function initSchema(db) {
  await Promise.all([
    db.collection('users').createIndex({ id: 1 }, { unique: true }),
    db.collection('users').createIndex({ username: 1 }, { unique: true }),
    db.collection('salon_settings').createIndex({ id: 1 }, { unique: true }),
    db.collection('services').createIndex({ id: 1 }, { unique: true }),
    db.collection('services').createIndex({ name: 1 }, { unique: true }),
    db.collection('customers').createIndex({ id: 1 }, { unique: true }),
    db.collection('customers').createIndex(
      { mobile: 1 },
      { unique: true, partialFilterExpression: { mobile: { $gt: '' } } }
    ),
    db.collection('customers').createIndex({ name: 1 }),
    db.collection('visits').createIndex({ id: 1 }, { unique: true }),
    db.collection('visits').createIndex({ entry_number: 1 }, { unique: true }),
    db.collection('visits').createIndex({ visit_date: -1, visit_time: -1 }),
    db.collection('visits').createIndex({ customer_id: 1 }),
    db.collection('visit_services').createIndex({ id: 1 }, { unique: true }),
    db.collection('visit_services').createIndex({ visit_id: 1 }),
    db.collection('payments').createIndex({ id: 1 }, { unique: true }),
    db.collection('payments').createIndex({ visit_id: 1 }),
    db.collection('expenses').createIndex({ id: 1 }, { unique: true }),
    db.collection('expenses').createIndex({ expense_date: -1 }),
  ]);
}

async function ensureDefaults(db) {
  await ensureCounterBase(db, 'entry_number', 100);

  const userCount = await db.collection('users').countDocuments();
  if (userCount === 0) {
    const id = await getNextSequence(db, 'users');
    await db.collection('users').insertOne({
      id,
      username: 'admin',
      display_name: 'SJ Aura Owner',
      password_hash: hashPassword('sjaura123'),
      role: 'owner',
      created_at: formatLocalDateTime(),
    });
  }

  const settingsRow = await db.collection('salon_settings').findOne({ id: 1 });
  if (!settingsRow) {
    await db.collection('salon_settings').insertOne({
      id: 1,
      salon_name: 'SJ Aura',
      tagline: 'Beauty, Elegance & Care',
      phone: '+91 98765 43210',
      address: '24 Rosebud Arcade, MG Road',
      gst_number: '',
      currency_symbol: '₹',
      sample_initialized: 0,
      updated_at: formatLocalDateTime(),
    });
  }

  const serviceCount = await db.collection('services').countDocuments();
  if (serviceCount === 0) {
    for (const svc of DEFAULT_SERVICES) {
      const id = await getNextSequence(db, 'services');
      await db.collection('services').insertOne({
        id,
        name: svc.name,
        category: svc.category,
        price: svc.price,
        is_active: 1,
        is_sample: 0,
        created_at: formatLocalDateTime(),
      });
    }
  }

  const currentSettings = await db.collection('salon_settings').findOne({ id: 1 });
  if (currentSettings && currentSettings.sample_initialized === 0 && !process.env.SKIP_SAMPLE_SEED) {
    await seedSampleData(db);
    await db.collection('salon_settings').updateOne(
      { id: 1 },
      { $set: { sample_initialized: 1, updated_at: formatLocalDateTime() } }
    );
  }
}

export async function seedSampleData(db) {
  const existingSampleVisits = await db.collection('visits').countDocuments({ is_sample: 1 });
  if (existingSampleVisits > 0) {
    return { added: false, message: 'Sample data is already loaded.' };
  }

  const allServices = await db.collection('services').find({}).toArray();
  const servicesMap = new Map(allServices.map((row) => [row.name, row]));

  const sampleCustomers = [
    { name: 'Priya Sharma', mobile: '9876501234', notes: 'Prefers herbal hair products' },
    { name: 'Ananya Verma', mobile: '9820112233', notes: 'Regular bridal & facial client' },
    { name: 'Kavita Nair', mobile: '9811223344', notes: 'Sensitive skin — gentle facial only' },
    { name: 'Meera Joshi', mobile: '9765432109', notes: 'Monthly hair spa & threading' },
    { name: 'Riya Kapoor', mobile: '9988776655', notes: 'Loves pastel nail art' },
    { name: 'Sneha Kulkarni', mobile: '9845098450', notes: '' },
    { name: 'Pooja Malhotra', mobile: '9890123456', notes: 'Prefers UPI payments' },
  ];

  const customerIds = [];
  for (const cust of sampleCustomers) {
    const existing = await db.collection('customers').findOne({ mobile: cust.mobile });
    if (existing) {
      customerIds.push(existing.id);
    } else {
      const id = await getNextSequence(db, 'customers');
      await db.collection('customers').insertOne({
        id,
        name: cust.name,
        mobile: cust.mobile,
        notes: cust.notes,
        is_sample: 1,
        created_at: formatLocalDateTime(),
        updated_at: formatLocalDateTime(),
      });
      customerIds.push(id);
    }
  }

  const maxVisit = await db
    .collection('visits')
    .find({}, { projection: { entry_number: 1 } })
    .sort({ entry_number: -1 })
    .limit(1)
    .toArray();
  const baseEntry = Math.max(100, maxVisit[0]?.entry_number || 100);
  await ensureCounterBase(db, 'entry_number', baseEntry);

  const sampleVisits = [
    {
      custIdx: 0,
      date: shiftLocalDate(0),
      time: '10:30',
      services: ['Haircut', 'Hair Spa', 'Threading'],
      discount: 150,
      method: 'UPI',
      status: 'Paid',
      received: null,
      notes: 'Happy with keratin spa',
    },
    {
      custIdx: 1,
      date: shiftLocalDate(0),
      time: '11:45',
      services: ['Facial', 'Cleanup', 'Manicure'],
      discount: 200,
      method: 'Card',
      status: 'Paid',
      received: null,
      notes: 'Gold facial package',
    },
    {
      custIdx: 2,
      date: shiftLocalDate(0),
      time: '13:15',
      services: ['Hair Colour', 'Hair Wash'],
      discount: 0,
      method: 'Cash',
      status: 'Partially Paid',
      received: 1500,
      notes: 'Balance ₹1,250 promised on next visit',
    },
    {
      custIdx: 4,
      date: shiftLocalDate(0),
      time: '14:40',
      services: ['Nail Art', 'Pedicure'],
      discount: 100,
      method: 'UPI',
      status: 'Paid',
      received: null,
      notes: 'Champagne glitter French tips',
    },
    {
      custIdx: 5,
      date: shiftLocalDate(0),
      time: '15:20',
      services: ['Waxing', 'Threading'],
      discount: 0,
      method: 'Cash',
      status: 'Unpaid',
      received: 0,
      notes: 'Regular neighbourhood client — pays evening',
    },
    {
      custIdx: 0,
      date: shiftLocalDate(-1),
      time: '12:00',
      services: ['Makeup', 'Hair Wash'],
      discount: 250,
      method: 'UPI',
      status: 'Paid',
      received: null,
      notes: 'Party makeup look',
    },
    {
      custIdx: 3,
      date: shiftLocalDate(-2),
      time: '16:10',
      services: ['Hair Straightening', 'Haircut'],
      discount: 350,
      method: 'Card',
      status: 'Paid',
      received: null,
      notes: 'Smooth finish treatment',
    },
    {
      custIdx: 6,
      date: shiftLocalDate(-4),
      time: '11:20',
      services: ['Facial', 'Pedicure', 'Threading'],
      discount: 100,
      method: 'Cash',
      status: 'Paid',
      received: null,
      notes: '',
    },
    {
      custIdx: 1,
      date: shiftLocalDate(-7),
      time: '15:00',
      services: ['Hair Spa', 'Manicure', 'Pedicure'],
      discount: 200,
      method: 'UPI',
      status: 'Paid',
      received: null,
      notes: 'Pre-event pampering session',
    },
    {
      custIdx: 3,
      date: shiftLocalDate(-12),
      time: '14:00',
      services: ['Cleanup', 'Waxing', 'Threading'],
      discount: 0,
      method: 'Cash',
      status: 'Paid',
      received: null,
      notes: '',
    },
    {
      custIdx: 0,
      date: shiftLocalDate(-18),
      time: '17:30',
      services: ['Haircut', 'Hair Wash'],
      discount: 0,
      method: 'UPI',
      status: 'Paid',
      received: null,
      notes: 'Trim & blow dry',
    },
  ];

  for (const v of sampleVisits) {
    const cust = sampleCustomers[v.custIdx];
    const custId = customerIds[v.custIdx];
    let subtotal = 0;
    const items = v.services.map((svcName) => {
      const svc = servicesMap.get(svcName);
      const price = svc ? svc.price : 500;
      subtotal += price;
      return { serviceId: svc ? svc.id : null, name: svcName, price };
    });

    const discount = Math.min(v.discount, subtotal);
    const finalAmount = subtotal - discount;
    let received = 0;
    if (v.status === 'Paid') received = finalAmount;
    else if (v.status === 'Partially Paid') received = Math.min(v.received ?? 0, finalAmount);
    const remaining = finalAmount - received;

    const visitId = await getNextSequence(db, 'visits');
    const entryNumber = await getNextSequence(db, 'entry_number');
    const now = formatLocalDateTime();

    await db.collection('visits').insertOne({
      id: visitId,
      entry_number: entryNumber,
      customer_id: custId,
      customer_name: cust.name,
      customer_mobile: cust.mobile,
      visit_date: v.date,
      visit_time: v.time,
      subtotal,
      discount,
      final_amount: finalAmount,
      payment_method: v.method,
      payment_status: v.status,
      amount_received: received,
      remaining_balance: remaining,
      notes: v.notes,
      is_sample: 1,
      created_at: now,
      updated_at: now,
    });

    for (const item of items) {
      const lineId = await getNextSequence(db, 'visit_services');
      await db.collection('visit_services').insertOne({
        id: lineId,
        visit_id: visitId,
        service_id: item.serviceId,
        service_name: item.name,
        price: item.price,
        quantity: 1,
      });
    }

    if (received > 0) {
      const payId = await getNextSequence(db, 'payments');
      await db.collection('payments').insertOne({
        id: payId,
        visit_id: visitId,
        amount: received,
        payment_method: v.method,
        payment_date: v.date,
        note: 'Initial sample payment',
        is_sample: 1,
        created_at: now,
      });
    }
  }

  const sampleExpenses = [
    {
      title: 'Loreal Hair Spa & Serum Stock',
      amount: 1450,
      date: shiftLocalDate(0),
      category: 'Beauty products',
      description: 'Monthly replenishment of hair spa masks and argan serum',
    },
    {
      title: 'Disposable Towels & Wax Strips',
      amount: 450,
      date: shiftLocalDate(0),
      category: 'Salon supplies',
      description: 'Hygiene supplies for facial and waxing rooms',
    },
    {
      title: 'Electricity Bill (Salon AC & Dryers)',
      amount: 3200,
      date: shiftLocalDate(-2),
      category: 'Electricity',
      description: 'Monthly commercial electricity bill',
    },
    {
      title: 'Assistant Stylist Advance',
      amount: 4500,
      date: shiftLocalDate(-5),
      category: 'Staff payments',
      description: 'Mid-month stylist payout',
    },
    {
      title: 'Herbal Tea & Guest Refreshments',
      amount: 600,
      date: shiftLocalDate(-9),
      category: 'Other expenses',
      description: 'Welcome beverages for salon guests',
    },
  ];

  for (const exp of sampleExpenses) {
    const expId = await getNextSequence(db, 'expenses');
    const now = formatLocalDateTime();
    await db.collection('expenses').insertOne({
      id: expId,
      title: exp.title,
      amount: exp.amount,
      expense_date: exp.date,
      category: exp.category,
      description: exp.description,
      is_sample: 1,
      created_at: now,
      updated_at: now,
    });
  }

  return { added: true, message: 'Sample data loaded successfully.' };
}

export async function removeSampleData(db) {
  const sampleVisitDocs = await db
    .collection('visits')
    .find({ is_sample: 1 }, { projection: { id: 1 } })
    .toArray();
  const sampleVisitIds = sampleVisitDocs.map((v) => v.id);

  if (sampleVisitIds.length > 0) {
    await db.collection('visit_services').deleteMany({ visit_id: { $in: sampleVisitIds } });
  }

  const payRes = await db.collection('payments').deleteMany({ is_sample: 1 });
  const visitRes = await db.collection('visits').deleteMany({ is_sample: 1 });
  const expRes = await db.collection('expenses').deleteMany({ is_sample: 1 });

  const remainingCustomerIds = await db.collection('visits').distinct('customer_id');
  const custRes = await db.collection('customers').deleteMany({
    is_sample: 1,
    id: { $nin: remainingCustomerIds },
  });
  const svcRes = await db.collection('services').deleteMany({ is_sample: 1 });

  return {
    deletedVisits: visitRes.deletedCount,
    deletedPayments: payRes.deletedCount,
    deletedExpenses: expRes.deletedCount,
    deletedCustomers: custRes.deletedCount,
    deletedServices: svcRes.deletedCount,
  };
}
