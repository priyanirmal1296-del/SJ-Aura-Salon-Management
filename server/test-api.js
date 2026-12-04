import 'dotenv/config';
import assert from 'node:assert/strict';
import test from 'node:test';

const testDbName = `sj_aura_test_${Date.now()}`;
process.env.MONGODB_DB_NAME = testDbName;
process.env.SKIP_SAMPLE_SEED = '1';

const { createApp } = await import('./index.js');
const { closeDb, getDb } = await import('./db.js');

let server;
let baseUrl;
let authCookie = '';

test.before(async () => {
  const app = createApp();
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
  const db = await getDb();
  await db.dropDatabase();
  await closeDb();
});

async function api(urlPath, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...(authCookie ? { Cookie: authCookie } : {}),
    ...(options.headers || {}),
  };
  const res = await fetch(`${baseUrl}${urlPath}`, { ...options, headers });
  const setCookie = res.headers.get('set-cookie');
  if (setCookie) {
    authCookie = setCookie.split(';')[0];
  }
  const data = await res.json();
  return { status: res.status, data };
}

test('Auth protection and login flow', async () => {
  const unauth = await api('/api/dashboard');
  assert.equal(unauth.status, 401);

  const badLogin = await api('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username: 'admin', password: 'wrong' }),
  });
  assert.equal(badLogin.status, 401);

  const goodLogin = await api('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username: 'admin', password: 'sjaura123' }),
  });
  assert.equal(goodLogin.status, 200);
  assert.equal(goodLogin.data.user.username, 'admin');

  const me = await api('/api/auth/me');
  assert.equal(me.status, 200);
  assert.equal(me.data.user.username, 'admin');
});

test('Services catalog preloaded with 14 default services & CRUD works', async () => {
  const list = await api('/api/services');
  assert.equal(list.status, 200);
  assert.ok(list.data.services.length >= 14);

  const created = await api('/api/services', {
    method: 'POST',
    body: JSON.stringify({ name: 'Bridal Mehendi', category: 'Makeup', price: 2200 }),
  });
  assert.equal(created.status, 201);
  assert.equal(created.data.service.price, 2200);

  const updated = await api(`/api/services/${created.data.service.id}`, {
    method: 'PUT',
    body: JSON.stringify({ price: 2500 }),
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.data.service.price, 2500);

  const del = await api(`/api/services/${created.data.service.id}`, { method: 'DELETE' });
  assert.equal(del.status, 200);
});

test('Customer visit CRUD, billing math, unpaid exclusion, edit non-duplication, and expenses profit math', async () => {
  const testDate = '2026-12-03';

  // 1. Paid UPI entry: 350 + 1200 = 1550 - 50 discount = 1500 final
  const v1 = await api('/api/visits', {
    method: 'POST',
    body: JSON.stringify({
      customerName: 'Neha Singh',
      customerMobile: '9911223344',
      visitDate: testDate,
      visitTime: '11:00',
      services: [
        { serviceName: 'Haircut', price: 350, quantity: 1 },
        { serviceName: 'Hair Spa', price: 1200, quantity: 1 },
      ],
      discount: 50,
      paymentMethod: 'UPI',
      paymentStatus: 'Paid',
      notes: 'First visit',
    }),
  });
  assert.equal(v1.status, 201);
  assert.equal(v1.data.visit.subtotal, 1550);
  assert.equal(v1.data.visit.final_amount, 1500);
  assert.equal(v1.data.visit.amount_received, 1500);
  assert.equal(v1.data.visit.remaining_balance, 0);

  // 2. Partially Paid Cash entry: 1500 - 0 = 1500, received 600, pending 900
  const v2 = await api('/api/visits', {
    method: 'POST',
    body: JSON.stringify({
      customerName: 'Sonal Mehta',
      customerMobile: '9922334455',
      visitDate: testDate,
      visitTime: '12:30',
      services: [{ serviceName: 'Facial', price: 1500, quantity: 1 }],
      discount: 0,
      paymentMethod: 'Cash',
      paymentStatus: 'Partially Paid',
      amountReceived: 600,
    }),
  });
  assert.equal(v2.status, 201);
  assert.equal(v2.data.visit.amount_received, 600);
  assert.equal(v2.data.visit.remaining_balance, 900);

  // 3. Unpaid Card entry: 700, received must be 0!
  const v3 = await api('/api/visits', {
    method: 'POST',
    body: JSON.stringify({
      customerName: 'Aarti Rao',
      customerMobile: '9933445566',
      visitDate: testDate,
      visitTime: '14:00',
      services: [{ serviceName: 'Manicure', price: 700, quantity: 1 }],
      discount: 0,
      paymentMethod: 'Card',
      paymentStatus: 'Unpaid',
      amountReceived: 500,
    }),
  });
  assert.equal(v3.status, 201);
  assert.equal(v3.data.visit.amount_received, 0);
  assert.equal(v3.data.visit.remaining_balance, 700);

  // 4. Add expense of 500 on testDate
  const exp = await api('/api/expenses', {
    method: 'POST',
    body: JSON.stringify({
      title: 'Rose Water & Towels',
      amount: 500,
      expenseDate: testDate,
      category: 'Salon supplies',
      description: 'Daily stock',
    }),
  });
  assert.equal(exp.status, 201);

  let summary = await api(`/api/visits/summary?date=${testDate}`);
  assert.equal(summary.data.summary.totalCustomers, 3);
  assert.equal(summary.data.summary.totalSales, 3700);
  assert.equal(summary.data.summary.totalUpiReceived, 1500);
  assert.equal(summary.data.summary.totalCashReceived, 600);
  assert.equal(summary.data.summary.totalCardReceived, 0);
  assert.equal(summary.data.summary.totalAmountReceived, 2100);
  assert.equal(summary.data.summary.totalPending, 1600);
  assert.equal(summary.data.summary.totalExpenses, 500);
  assert.equal(summary.data.summary.netProfit, 1600);

  // 5. Edit v2 (must NOT duplicate calculations!)
  const edited = await api(`/api/visits/${v2.data.visit.id}`, {
    method: 'PUT',
    body: JSON.stringify({
      customerName: 'Sonal Mehta',
      customerMobile: '9922334455',
      visitDate: testDate,
      visitTime: '12:30',
      services: [{ serviceName: 'Facial', price: 1500, quantity: 1 }],
      discount: 100,
      paymentMethod: 'Cash',
      paymentStatus: 'Paid',
    }),
  });
  assert.equal(edited.status, 200);
  assert.equal(edited.data.visit.final_amount, 1400);
  assert.equal(edited.data.visit.amount_received, 1400);
  assert.equal(edited.data.visit.remaining_balance, 0);
  assert.equal(edited.data.visit.payments.length, 1);

  summary = await api(`/api/visits/summary?date=${testDate}`);
  assert.equal(summary.data.summary.totalSales, 3600);
  assert.equal(summary.data.summary.totalCashReceived, 1400);
  assert.equal(summary.data.summary.totalAmountReceived, 2900);
  assert.equal(summary.data.summary.totalPending, 700);
  assert.equal(summary.data.summary.netProfit, 2400);

  // 6. Customer history lookup
  const customersRes = await api('/api/customers?search=9911223344');
  assert.equal(customersRes.data.customers.length, 1);
  const custId = customersRes.data.customers[0].id;
  const histRes = await api(`/api/customers/${custId}/history`);
  assert.equal(histRes.data.stats.totalVisits, 1);
  assert.equal(histRes.data.stats.totalSpent, 1500);

  // 7. Delete v3 & verify updated totals
  const delV3 = await api(`/api/visits/${v3.data.visit.id}`, { method: 'DELETE' });
  assert.equal(delV3.status, 200);
  summary = await api(`/api/visits/summary?date=${testDate}`);
  assert.equal(summary.data.summary.totalCustomers, 2);
  assert.equal(summary.data.summary.totalPending, 0);

  // 8. Load and remove sample data without deleting real records!
  const loadSample = await api('/api/settings/load-sample', { method: 'POST' });
  assert.equal(loadSample.status, 200);
  const removeSample = await api('/api/settings/remove-sample', { method: 'POST' });
  assert.equal(removeSample.status, 200);
  assert.ok(removeSample.data.deletedVisits > 0);

  // Real records must still exist!
  const remainingVisits = await api(`/api/visits?date=${testDate}`);
  assert.equal(remainingVisits.data.visits.length, 2);

  // 9. Verify Reports & Expenses daily/monthly separation endpoints
  const expensesRes = await api(`/api/expenses?date=${testDate}&month=${testDate.slice(0, 7)}`);
  assert.equal(expensesRes.status, 200);
  assert.equal(expensesRes.data.dailyTotal, 500);
  assert.equal(expensesRes.data.monthlyTotal, 500);

  const reportsRes = await api(`/api/reports?date=${testDate}&month=${testDate.slice(0, 7)}`);
  assert.equal(reportsRes.status, 200);
  assert.equal(reportsRes.data.monthlyReport.totalSales, 2900);
  assert.equal(reportsRes.data.monthlyReport.netProfit, 2400);
  assert.ok(reportsRes.data.popularServices.length >= 2);
});

test('Admin Panel overview, user RBAC, staff creation, password reset, and deletion', async () => {
  const overview = await api('/api/admin/overview');
  assert.equal(overview.status, 200);
  assert.ok(overview.data.users.length >= 1);
  assert.equal(overview.data.users[0].password_hash, undefined);
  assert.equal(overview.data.totals.totalRevenueReceived, 2900);

  const createdStaff = await api('/api/admin/users', {
    method: 'POST',
    body: JSON.stringify({
      username: 'priya.desk',
      displayName: 'Priya Front Desk',
      password: 'desk1234',
      role: 'staff',
    }),
  });
  assert.equal(createdStaff.status, 201);
  assert.equal(createdStaff.data.user.role, 'staff');

  const ownerReset = await api(`/api/admin/users/${createdStaff.data.user.id}`, {
    method: 'PUT',
    body: JSON.stringify({ newPassword: 'newpass99' }),
  });
  assert.equal(ownerReset.status, 200);

  // Staff user can log in with reset password, but gets 403 on /api/admin/overview
  const staffLogin = await api('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username: 'priya.desk', password: 'newpass99' }),
  });
  assert.equal(staffLogin.status, 200);

  const forbiddenAdmin = await api('/api/admin/overview');
  assert.equal(forbiddenAdmin.status, 403);

  // Switch back to owner admin and clean up test staff account
  const adminLogin = await api('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username: 'admin', password: 'sjaura123' }),
  });
  assert.equal(adminLogin.status, 200);

  const selfDel = await api('/api/admin/users/1', { method: 'DELETE' });
  assert.equal(selfDel.status, 400);

  const staffDel = await api(`/api/admin/users/${createdStaff.data.user.id}`, {
    method: 'DELETE',
  });
  assert.equal(staffDel.status, 200);
});
