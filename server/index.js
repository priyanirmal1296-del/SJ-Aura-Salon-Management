import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { requireAuth } from './auth.js';
import { formatLocalDate, getDb } from './db.js';
import authRoutes from './routes/auth.js';
import servicesRoutes from './routes/services.js';
import visitsRoutes, { getDailySummaryData } from './routes/visits.js';
import customersRoutes from './routes/customers.js';
import expensesRoutes from './routes/expenses.js';
import reportsRoutes from './routes/reports.js';
import settingsRoutes from './routes/settings.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createApp() {
  getDb();

  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (req, res) => {
    res.json({ ok: true, salon: 'SJ Aura', date: formatLocalDate() });
  });

  app.use('/api/auth', authRoutes);

  // Protect all salon business data endpoints
  app.use('/api/services', requireAuth, servicesRoutes);
  app.use('/api/visits', requireAuth, visitsRoutes);
  app.use('/api/customers', requireAuth, customersRoutes);
  app.use('/api/expenses', requireAuth, expensesRoutes);
  app.use('/api/reports', requireAuth, reportsRoutes);
  app.use('/api/settings', requireAuth, settingsRoutes);

  app.get('/api/dashboard', requireAuth, (req, res) => {
    const db = getDb();
    const today = req.query.date ? String(req.query.date) : formatLocalDate();
    const data = getDailySummaryData(db, today);
    const pendingEntries = db
      .prepare('SELECT COUNT(*) AS cnt, COALESCE(SUM(remaining_balance), 0) AS total FROM visits WHERE remaining_balance > 0')
      .get();
    res.json({
      ...data,
      allTimePending: {
        count: Number(pendingEntries.cnt || 0),
        amount: Math.round(Number(pendingEntries.total || 0) * 100) / 100,
      },
    });
  });

  // Serve built frontend if present
  const distDir = path.join(__dirname, '..', 'client', 'dist');
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get(/^(?!\/api\/).*/, (req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  return app;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const port = Number(process.env.PORT || 4000);
  const app = createApp();
  app.listen(port, () => {
    console.log(`SJ Aura API server running on http://localhost:${port}`);
  });
}
