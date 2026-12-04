import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { requireAuth, requireOwner } from './auth.js';
import { formatLocalDate, getDb } from './db.js';
import adminRoutes from './routes/admin.js';
import authRoutes from './routes/auth.js';
import servicesRoutes from './routes/services.js';
import visitsRoutes, { getDailySummaryData } from './routes/visits.js';
import customersRoutes from './routes/customers.js';
import expensesRoutes from './routes/expenses.js';
import reportsRoutes from './routes/reports.js';
import settingsRoutes from './routes/settings.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createApp() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', async (_req, res) => {
    await getDb();
    res.json({ ok: true, salon: 'SJ Aura', database: 'mongodb', date: formatLocalDate() });
  });

  app.use('/api/auth', authRoutes);

  // Protect all salon business data endpoints
  app.use('/api/services', requireAuth, servicesRoutes);
  app.use('/api/visits', requireAuth, visitsRoutes);
  app.use('/api/customers', requireAuth, customersRoutes);
  app.use('/api/expenses', requireAuth, expensesRoutes);
  app.use('/api/reports', requireAuth, reportsRoutes);
  app.use('/api/settings', requireAuth, settingsRoutes);
  app.use('/api/admin', requireAuth, requireOwner, adminRoutes);

  app.get('/api/dashboard', requireAuth, async (req, res) => {
    const db = await getDb();
    const today = req.query.date ? String(req.query.date) : formatLocalDate();
    const data = await getDailySummaryData(db, today);

    const pendingVisits = await db
      .collection('visits')
      .find({ remaining_balance: { $gt: 0 } }, { projection: { remaining_balance: 1 } })
      .toArray();

    const pendingTotal = pendingVisits.reduce(
      (sum, v) => sum + Number(v.remaining_balance || 0),
      0
    );

    res.json({
      ...data,
      allTimePending: {
        count: pendingVisits.length,
        amount: Math.round(pendingTotal * 100) / 100,
      },
    });
  });

  // Serve built frontend if present
  const distDir = path.join(__dirname, '..', 'client', 'dist');
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get(/^(?!\/api(?:\/|$)).*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.use((err, _req, res, _next) => {
    console.error('SJ Aura API error:', err);
    res.status(err?.status || 500).json({ error: err?.message || 'Internal server error.' });
  });

  return app;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const port = Number(process.env.PORT || 4000);
  const app = createApp();
  await getDb();
  app.listen(port, () => {
    console.log(`SJ Aura API server running on http://localhost:${port}`);
  });
}
