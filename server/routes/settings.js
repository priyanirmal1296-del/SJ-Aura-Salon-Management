import { Router } from 'express';
import { getDb, removeSampleData, seedSampleData } from '../db.js';

const router = Router();

router.get('/', (req, res) => {
  const db = getDb();
  const settings = db.prepare('SELECT * FROM salon_settings WHERE id = 1').get();
  const counts = {
    customers: db.prepare('SELECT COUNT(*) AS cnt FROM customers').get().cnt,
    visits: db.prepare('SELECT COUNT(*) AS cnt FROM visits').get().cnt,
    services: db.prepare('SELECT COUNT(*) AS cnt FROM services').get().cnt,
    expenses: db.prepare('SELECT COUNT(*) AS cnt FROM expenses').get().cnt,
    sampleVisits: db.prepare('SELECT COUNT(*) AS cnt FROM visits WHERE is_sample = 1').get().cnt,
    sampleExpenses: db.prepare('SELECT COUNT(*) AS cnt FROM expenses WHERE is_sample = 1').get().cnt,
  };

  res.json({
    settings,
    counts,
    database: {
      engine: process.env.DATABASE_URL ? 'PostgreSQL / Supabase' : 'SQLite (Persistent Local Storage)',
      supabaseSchemaPath: 'supabase/schema.sql',
    },
  });
});

router.put('/', (req, res) => {
  const { salonName, tagline, phone, address, gstNumber } = req.body || {};
  const db = getDb();
  const current = db.prepare('SELECT * FROM salon_settings WHERE id = 1').get();

  db.prepare(
    `UPDATE salon_settings SET
      salon_name = ?, tagline = ?, phone = ?, address = ?, gst_number = ?,
      updated_at = datetime('now', 'localtime')
    WHERE id = 1`
  ).run(
    salonName !== undefined ? String(salonName).trim() || 'SJ Aura' : current.salon_name,
    tagline !== undefined ? String(tagline).trim() : current.tagline,
    phone !== undefined ? String(phone).trim() : current.phone,
    address !== undefined ? String(address).trim() : current.address,
    gstNumber !== undefined ? String(gstNumber).trim() : current.gst_number
  );

  const updated = db.prepare('SELECT * FROM salon_settings WHERE id = 1').get();
  res.json({ settings: updated });
});

router.post('/remove-sample', (req, res) => {
  const db = getDb();
  const result = removeSampleData(db);
  res.json({
    message: 'Sample data removed permanently. Your real salon records were preserved.',
    ...result,
  });
});

router.post('/load-sample', (req, res) => {
  const db = getDb();
  const result = seedSampleData(db);
  res.json(result);
});

router.get('/export', (req, res) => {
  const db = getDb();
  const backup = {
    exportedAt: new Date().toISOString(),
    settings: db.prepare('SELECT * FROM salon_settings WHERE id = 1').get(),
    services: db.prepare('SELECT * FROM services ORDER BY id ASC').all(),
    customers: db.prepare('SELECT * FROM customers ORDER BY id ASC').all(),
    visits: db.prepare('SELECT * FROM visits ORDER BY id ASC').all(),
    visit_services: db.prepare('SELECT * FROM visit_services ORDER BY id ASC').all(),
    payments: db.prepare('SELECT * FROM payments ORDER BY id ASC').all(),
    expenses: db.prepare('SELECT * FROM expenses ORDER BY id ASC').all(),
  };
  res.setHeader('Content-Disposition', 'attachment; filename="sj-aura-backup.json"');
  res.json(backup);
});

export default router;
