import { Router } from 'express';
import bcrypt from 'bcryptjs';
import db from '../db.js';
import { signToken, requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/async.js';

const router = Router();

function publicUser(u) {
  return { id: u.id, name: u.name, email: u.email, role: u.role };
}

// POST /api/auth/register  { name, email, password }
router.post('/register', asyncHandler(async (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password) {
    return res.status(400).json({ error: 'name, email and password are required.' });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  }
  const exists = await db.get('SELECT id FROM users WHERE email = @email', { email });
  if (exists) return res.status(409).json({ error: 'Email already registered.' });

  const hash = bcrypt.hashSync(password, 10);
  const id = await db.insert(
    'INSERT INTO users (name, email, password_hash) VALUES (@name, @email, @hash)',
    { name, email, hash }
  );
  const user = await db.get('SELECT * FROM users WHERE id = @id', { id });

  const token = signToken({ id: user.id, role: user.role });
  res.status(201).json({ data: { user: publicUser(user), token } });
}));

// POST /api/auth/login  { email, password }
router.post('/login', asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: 'email and password are required.' });
  }
  const user = await db.get('SELECT * FROM users WHERE email = @email', { email });
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }
  const token = signToken({ id: user.id, role: user.role });
  res.json({ data: { user: publicUser(user), token } });
}));

// GET /api/auth/me
router.get('/me', requireAuth, asyncHandler(async (req, res) => {
  const user = await db.get('SELECT * FROM users WHERE id = @id', { id: req.user.id });
  if (!user) return res.status(404).json({ error: 'User not found.' });
  res.json({ data: publicUser(user) });
}));

export default router;
