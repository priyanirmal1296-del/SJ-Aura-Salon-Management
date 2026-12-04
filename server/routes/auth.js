import { Router } from 'express';
import { getDb, stripId } from '../db.js';
import {
  COOKIE_NAME,
  createSessionToken,
  hashPassword,
  requireAuth,
  verifyPassword,
} from '../auth.js';

const router = Router();

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

router.get('/me', requireAuth, (req, res) => {
  res.json({
    user: {
      id: req.user.uid,
      username: req.user.username,
      displayName: req.user.displayName,
      role: req.user.role,
    },
  });
});

router.post('/login', async (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password are required.' });
  }

  const db = await getDb();
  const cleanUser = escapeRegex(String(username).trim());
  const user = await db
    .collection('users')
    .findOne({ username: { $regex: `^${cleanUser}$`, $options: 'i' } });

  if (!user || !verifyPassword(String(password), user.password_hash)) {
    return res.status(401).json({ error: 'Invalid username or password.' });
  }

  const clean = stripId(user);
  const token = createSessionToken(clean);
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });

  res.json({
    token,
    user: {
      id: clean.id,
      username: clean.username,
      displayName: clean.display_name,
      role: clean.role,
    },
  });
});

router.post('/logout', (_req, res) => {
  res.clearCookie(COOKIE_NAME, { path: '/' });
  res.json({ ok: true });
});

router.post('/change-password', requireAuth, async (req, res) => {
  const { currentPassword, newPassword, displayName } = req.body || {};
  const db = await getDb();
  const user = await db.collection('users').findOne({ id: req.user.uid });
  if (!user) {
    return res.status(404).json({ error: 'User not found.' });
  }

  const updates = {};

  if (newPassword !== undefined && newPassword !== '') {
    if (!currentPassword || !verifyPassword(String(currentPassword), user.password_hash)) {
      return res.status(400).json({ error: 'Current password is incorrect.' });
    }
    if (String(newPassword).length < 4) {
      return res.status(400).json({ error: 'New password must be at least 4 characters long.' });
    }
    updates.password_hash = hashPassword(String(newPassword));
  }

  if (displayName && String(displayName).trim()) {
    updates.display_name = String(displayName).trim();
  }

  if (Object.keys(updates).length > 0) {
    await db.collection('users').updateOne({ id: user.id }, { $set: updates });
  }

  const updated = stripId(await db.collection('users').findOne({ id: user.id }));
  const token = createSessionToken(updated);
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });

  res.json({
    message: 'Account credentials updated successfully.',
    user: {
      id: updated.id,
      username: updated.username,
      displayName: updated.display_name,
      role: updated.role,
    },
  });
});

export default router;
