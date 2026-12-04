import { Router } from 'express';
import {
  formatLocalDateTime,
  getDb,
  removeSampleData,
  seedSampleData,
  stripId,
  stripIds,
} from '../db.js';

const router = Router();

router.get('/', async (_req, res) => {
  const db = await getDb();
  const [settings, customers, visits, services, expenses, sampleVisits, sampleExpenses] =
    await Promise.all([
      db.collection('salon_settings').findOne({ id: 1 }),
      db.collection('customers').countDocuments(),
      db.collection('visits').countDocuments(),
      db.collection('services').countDocuments(),
      db.collection('expenses').countDocuments(),
      db.collection('visits').countDocuments({ is_sample: 1 }),
      db.collection('expenses').countDocuments({ is_sample: 1 }),
    ]);

  res.json({
    settings: stripId(settings),
    counts: {
      customers,
      visits,
      services,
      expenses,
      sampleVisits,
      sampleExpenses,
    },
    database: {
      engine: `MongoDB Atlas (${process.env.MONGODB_DB_NAME || 'sj_aura'})`,
      supabaseSchemaPath: 'supabase/schema.sql',
    },
  });
});

router.put('/', async (req, res) => {
  const { salonName, tagline, phone, address, gstNumber } = req.body || {};
  const db = await getDb();
  const current = await db.collection('salon_settings').findOne({ id: 1 });

  await db.collection('salon_settings').updateOne(
    { id: 1 },
    {
      $set: {
        salon_name:
          salonName !== undefined ? String(salonName).trim() || 'SJ Aura' : current.salon_name,
        tagline: tagline !== undefined ? String(tagline).trim() : current.tagline,
        phone: phone !== undefined ? String(phone).trim() : current.phone,
        address: address !== undefined ? String(address).trim() : current.address,
        gst_number: gstNumber !== undefined ? String(gstNumber).trim() : current.gst_number,
        updated_at: formatLocalDateTime(),
      },
    }
  );

  const updated = await db.collection('salon_settings').findOne({ id: 1 });
  res.json({ settings: stripId(updated) });
});

router.post('/remove-sample', async (_req, res) => {
  const db = await getDb();
  const result = await removeSampleData(db);
  res.json({
    message: 'Sample data removed permanently. Your real salon records were preserved.',
    ...result,
  });
});

router.post('/load-sample', async (_req, res) => {
  const db = await getDb();
  const result = await seedSampleData(db);
  res.json(result);
});

router.get('/export', async (_req, res) => {
  const db = await getDb();
  const [settings, services, customers, visits, visitServices, payments, expenses] =
    await Promise.all([
      db.collection('salon_settings').findOne({ id: 1 }),
      db.collection('services').find({}).sort({ id: 1 }).toArray(),
      db.collection('customers').find({}).sort({ id: 1 }).toArray(),
      db.collection('visits').find({}).sort({ id: 1 }).toArray(),
      db.collection('visit_services').find({}).sort({ id: 1 }).toArray(),
      db.collection('payments').find({}).sort({ id: 1 }).toArray(),
      db.collection('expenses').find({}).sort({ id: 1 }).toArray(),
    ]);

  const backup = {
    exportedAt: new Date().toISOString(),
    settings: stripId(settings),
    services: stripIds(services),
    customers: stripIds(customers),
    visits: stripIds(visits),
    visit_services: stripIds(visitServices),
    payments: stripIds(payments),
    expenses: stripIds(expenses),
  };
  res.setHeader('Content-Disposition', 'attachment; filename="sj-aura-backup.json"');
  res.json(backup);
});

export default router;
