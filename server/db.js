import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hashPassword } from './auth.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const DB_PATH = process.env.DB_PATH || path.join(DATA_DIR, 'sj_aura.db');

export function formatLocalDate(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function shiftLocalDate(daysOffset) {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return formatLocalDate(d);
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

let dbInstance = null;

export function getDb() {
  if (dbInstance) return dbInstance;

  if (DB_PATH !== ':memory:') {
    fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  }

  const db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  initSchema(db);
  ensureDefaults(db);

  dbInstance = db;
  return db;
}

export function closeDb() {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}

function initSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      display_name TEXT NOT NULL DEFAULT 'Salon Owner',
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'owner',
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS salon_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      salon_name TEXT NOT NULL DEFAULT 'SJ Aura',
      tagline TEXT NOT NULL DEFAULT 'Beauty, Elegance & Care',
      phone TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      gst_number TEXT NOT NULL DEFAULT '',
      currency_symbol TEXT NOT NULL DEFAULT '₹',
      sample_initialized INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS services (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      category TEXT NOT NULL DEFAULT 'Other',
      price REAL NOT NULL CHECK (price >= 0),
      is_active INTEGER NOT NULL DEFAULT 1,
      is_sample INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      mobile TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      is_sample INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_customers_mobile_unique
      ON customers(mobile) WHERE mobile <> '';
    CREATE INDEX IF NOT EXISTS idx_customers_name ON customers(name);

    CREATE TABLE IF NOT EXISTS visits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      entry_number INTEGER NOT NULL UNIQUE,
      customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
      customer_name TEXT NOT NULL,
      customer_mobile TEXT NOT NULL,
      visit_date TEXT NOT NULL,
      visit_time TEXT NOT NULL,
      subtotal REAL NOT NULL CHECK (subtotal >= 0),
      discount REAL NOT NULL DEFAULT 0 CHECK (discount >= 0),
      final_amount REAL NOT NULL CHECK (final_amount >= 0),
      payment_method TEXT NOT NULL CHECK (payment_method IN ('Cash', 'UPI', 'Card')),
      payment_status TEXT NOT NULL CHECK (payment_status IN ('Paid', 'Partially Paid', 'Unpaid')),
      amount_received REAL NOT NULL DEFAULT 0 CHECK (amount_received >= 0),
      remaining_balance REAL NOT NULL DEFAULT 0 CHECK (remaining_balance >= 0),
      notes TEXT NOT NULL DEFAULT '',
      is_sample INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      CHECK (amount_received <= final_amount)
    );

    CREATE INDEX IF NOT EXISTS idx_visits_date ON visits(visit_date DESC, visit_time DESC);
    CREATE INDEX IF NOT EXISTS idx_visits_customer ON visits(customer_id);

    CREATE TABLE IF NOT EXISTS visit_services (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      visit_id INTEGER NOT NULL REFERENCES visits(id) ON DELETE CASCADE,
      service_id INTEGER REFERENCES services(id) ON DELETE SET NULL,
      service_name TEXT NOT NULL,
      price REAL NOT NULL CHECK (price >= 0),
      quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0)
    );

    CREATE INDEX IF NOT EXISTS idx_visit_services_visit ON visit_services(visit_id);

    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      visit_id INTEGER NOT NULL REFERENCES visits(id) ON DELETE CASCADE,
      amount REAL NOT NULL CHECK (amount >= 0),
      payment_method TEXT NOT NULL CHECK (payment_method IN ('Cash', 'UPI', 'Card')),
      payment_date TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      is_sample INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE INDEX IF NOT EXISTS idx_payments_visit ON payments(visit_id);

    CREATE TABLE IF NOT EXISTS expenses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      amount REAL NOT NULL CHECK (amount > 0),
      expense_date TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      is_sample INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(expense_date DESC);
  `);
}

function ensureDefaults(db) {
  const userCount = db.prepare('SELECT COUNT(*) AS cnt FROM users').get().cnt;
  if (userCount === 0) {
    db.prepare(
      'INSERT INTO users (username, display_name, password_hash, role) VALUES (?, ?, ?, ?)'
    ).run('admin', 'SJ Aura Owner', hashPassword('sjaura123'), 'owner');
  }

  const settingsRow = db.prepare('SELECT id, sample_initialized FROM salon_settings WHERE id = 1').get();
  if (!settingsRow) {
    db.prepare(
      `INSERT INTO salon_settings (id, salon_name, tagline, phone, address, gst_number, currency_symbol, sample_initialized)
       VALUES (1, 'SJ Aura', 'Beauty, Elegance & Care', '+91 98765 43210', '24 Rosebud Arcade, MG Road', '', '₹', 0)`
    ).run();
  }

  const serviceCount = db.prepare('SELECT COUNT(*) AS cnt FROM services').get().cnt;
  if (serviceCount === 0) {
    const insertService = db.prepare(
      'INSERT INTO services (name, category, price, is_active, is_sample) VALUES (?, ?, ?, 1, 0)'
    );
    for (const svc of DEFAULT_SERVICES) {
      insertService.run(svc.name, svc.category, svc.price);
    }
  }

  const currentSettings = db.prepare('SELECT sample_initialized FROM salon_settings WHERE id = 1').get();
  if (currentSettings && currentSettings.sample_initialized === 0 && !process.env.SKIP_SAMPLE_SEED) {
    seedSampleData(db);
    db.prepare('UPDATE salon_settings SET sample_initialized = 1 WHERE id = 1').run();
  }
}

export function seedSampleData(db) {
  const existingSampleVisits = db.prepare('SELECT COUNT(*) AS cnt FROM visits WHERE is_sample = 1').get().cnt;
  if (existingSampleVisits > 0) {
    return { added: false, message: 'Sample data is already loaded.' };
  }

  const servicesMap = new Map();
  for (const row of db.prepare('SELECT id, name, price FROM services').all()) {
    servicesMap.set(row.name, row);
  }

  const sampleCustomers = [
    { name: 'Priya Sharma', mobile: '9876501234', notes: 'Prefers herbal hair products' },
    { name: 'Ananya Verma', mobile: '9820112233', notes: 'Regular bridal & facial client' },
    { name: 'Kavita Nair', mobile: '9811223344', notes: 'Sensitive skin — gentle facial only' },
    { name: 'Meera Joshi', mobile: '9765432109', notes: 'Monthly hair spa & threading' },
    { name: 'Riya Kapoor', mobile: '9988776655', notes: 'Loves pastel nail art' },
    { name: 'Sneha Kulkarni', mobile: '9845098450', notes: '' },
    { name: 'Pooja Malhotra', mobile: '9890123456', notes: 'Prefers UPI payments' },
  ];

  const getOrInsertCustomer = (cust) => {
    const existing = db.prepare('SELECT id FROM customers WHERE mobile = ?').get(cust.mobile);
    if (existing) return existing.id;
    const res = db.prepare(
      'INSERT INTO customers (name, mobile, notes, is_sample) VALUES (?, ?, ?, 1)'
    ).run(cust.name, cust.mobile, cust.notes);
    return Number(res.lastInsertRowid);
  };

  const customerIds = sampleCustomers.map(getOrInsertCustomer);
  let nextEntry = (db.prepare('SELECT COALESCE(MAX(entry_number), 100) AS max_no FROM visits').get().max_no) + 1;

  const sampleVisits = [
    // Today's entries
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
    // Recent past days for weekly & monthly reports + customer history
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

  const insertVisit = db.prepare(`
    INSERT INTO visits (
      entry_number, customer_id, customer_name, customer_mobile,
      visit_date, visit_time, subtotal, discount, final_amount,
      payment_method, payment_status, amount_received, remaining_balance, notes, is_sample
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
  `);
  const insertVisitSvc = db.prepare(`
    INSERT INTO visit_services (visit_id, service_id, service_name, price, quantity)
    VALUES (?, ?, ?, ?, 1)
  `);
  const insertPayment = db.prepare(`
    INSERT INTO payments (visit_id, amount, payment_method, payment_date, note, is_sample)
    VALUES (?, ?, ?, ?, ?, 1)
  `);

  db.exec('BEGIN');
  try {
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

      const res = insertVisit.run(
        nextEntry++,
        custId,
        cust.name,
        cust.mobile,
        v.date,
        v.time,
        subtotal,
        discount,
        finalAmount,
        v.method,
        v.status,
        received,
        remaining,
        v.notes
      );
      const visitId = Number(res.lastInsertRowid);

      for (const item of items) {
        insertVisitSvc.run(visitId, item.serviceId, item.name, item.price);
      }
      if (received > 0) {
        insertPayment.run(visitId, received, v.method, v.date, 'Initial sample payment');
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

    const insertExpense = db.prepare(`
      INSERT INTO expenses (title, amount, expense_date, category, description, is_sample)
      VALUES (?, ?, ?, ?, ?, 1)
    `);
    for (const exp of sampleExpenses) {
      insertExpense.run(exp.title, exp.amount, exp.date, exp.category, exp.description);
    }

    db.exec('COMMIT');
    return { added: true, message: 'Sample data loaded successfully.' };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function removeSampleData(db) {
  db.exec('BEGIN');
  try {
    const deletedPayments = db.prepare('DELETE FROM payments WHERE is_sample = 1').run().changes;
    const deletedVisits = db.prepare('DELETE FROM visits WHERE is_sample = 1').run().changes;
    const deletedExpenses = db.prepare('DELETE FROM expenses WHERE is_sample = 1').run().changes;
    // Only delete sample customers who no longer have any real visits attached
    const deletedCustomers = db.prepare(`
      DELETE FROM customers
      WHERE is_sample = 1
        AND id NOT IN (SELECT DISTINCT customer_id FROM visits)
    `).run().changes;
    const deletedServices = db.prepare('DELETE FROM services WHERE is_sample = 1').run().changes;

    db.exec('COMMIT');
    return {
      deletedVisits,
      deletedPayments,
      deletedExpenses,
      deletedCustomers,
      deletedServices,
    };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
