import { Router } from 'express';
import { getDb } from '../db.js';
import {
  COOKIE_NAME,
  createSessionToken,
  hashPassword,
  requireAuth,
  verifyPassword,
} from '../auth.js';

const router = Router();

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

router.post('/login', (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password are required.' });
  }

  const db = getDb();
  const user = db
    .prepare('SELECT id, username, display_name, password_hash, role FROM users WHERE LOWER(username) = LOWER(?)')
    .get(String(username).trim());

  if (!user || !verifyPassword(String(password), user.password_hash)) {
    return res.status(401).json({ error: 'Invalid username or password.' });
  }

  const token = createSessionToken(user);
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });

  res.json({
    token,
    user: {
      id: user.id,
      username: user.username,
      displayName: user.display_name,
      role: user.role,
    },
  });
});

router.post('/logout', (req, res) => {
  res.clearCookie(COOKIE_NAME, { path: '/' });
  res.json({ ok: true });
});

router.post('/change-password', requireAuth, (req, res) => {
  const { currentPassword, newPassword, displayName } = req.body || {};
  const db = getDb();
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.uid);
  if (!user) {
    return res.status(404).json({ error: 'User not found.' });
  }

  if (newPassword !== undefined && newPassword !== '') {
    if (!currentPassword || !verifyPassword(String(currentPassword), user.password_hash)) {
      return res.status(400).json({ error: 'Current password is incorrect.' });
    }
    if (String(newPassword).length < 4) {
      return res.status(400).json({ error: 'New password must be at least 4 characters long.' });
    }
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(
      hashPassword(String(newPassword)),
      user.id
    );
  }

  if (displayName && String(displayName).trim()) {
    db.prepare('UPDATE users SET display_name = ? WHERE id = ?').run(
      String(displayName).trim(),
      user.id
    );
  }

  const updated = db
    .prepare('SELECT id, username, display_name, role FROM users WHERE id = ?')
    .get(user.id);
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
