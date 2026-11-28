import bcrypt from 'bcryptjs';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { exec, query } from '../../config/db';
import { COOKIE_NAME, COOKIE_OPTS, requireAuth, signToken } from '../../middleware/auth';
import { asyncHandler, HttpError, uid } from '../../utils/http';

const router = Router();
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false, message: { error: 'Muitas tentativas. Aguarde alguns minutos.' } });

const email = z.string().trim().toLowerCase().email().max(190);
const registerSchema = z.object({ name: z.string().trim().min(2).max(120), email, password: z.string().min(8).max(100) });
const loginSchema = z.object({ email, password: z.string().min(1).max(100) });

router.post('/register', authLimiter, asyncHandler(async (req, res) => {
  const d = registerSchema.parse(req.body);
  const hash = await bcrypt.hash(d.password, 12);
  try {
    const r = await exec('INSERT INTO users (name, email, password_hash) VALUES (?,?,?)', [d.name, d.email, hash]);
    await exec('INSERT INTO user_profiles (user_id) VALUES (?)', [r.insertId]);
    res.cookie(COOKIE_NAME, signToken(r.insertId), COOKIE_OPTS).status(201).json({ user: { id: r.insertId, name: d.name, email: d.email } });
  } catch (e) {
    if ((e as { code?: string }).code === 'ER_DUP_ENTRY') throw new HttpError(409, 'Este e-mail já está cadastrado');
    throw e;
  }
}));

router.post('/login', authLimiter, asyncHandler(async (req, res) => {
  const d = loginSchema.parse(req.body);
  const [u] = await query('SELECT id, name, email, password_hash FROM users WHERE email=?', [d.email]);
  const ok = u ? await bcrypt.compare(d.password, u.password_hash) : false;
  if (!u || !ok) throw new HttpError(401, 'E-mail ou senha incorretos');
  res.cookie(COOKIE_NAME, signToken(u.id), COOKIE_OPTS).json({ user: { id: u.id, name: u.name, email: u.email } });
}));

router.post('/logout', (_req, res) => {
  res.clearCookie(COOKIE_NAME, { ...COOKIE_OPTS, maxAge: undefined }).json({ ok: true });
});

router.get('/me', requireAuth, asyncHandler(async (req, res) => {
  const [u] = await query('SELECT id, name, email, is_demo FROM users WHERE id=?', [uid(req)]);
  if (!u) throw new HttpError(401, 'Usuário não encontrado');
  res.json({ user: { id: u.id, name: u.name, email: u.email, isDemo: Boolean(u.is_demo) } });
}));

router.patch('/me', requireAuth, asyncHandler(async (req, res) => {
  const d = z.object({ name: z.string().trim().min(2).max(120), email }).parse(req.body);
  try {
    await exec('UPDATE users SET name=?, email=? WHERE id=?', [d.name, d.email, uid(req)]);
  } catch (e) {
    if ((e as { code?: string }).code === 'ER_DUP_ENTRY') throw new HttpError(409, 'Este e-mail já está em uso');
    throw e;
  }
  res.json({ user: { id: uid(req), ...d } });
}));

router.post('/change-password', requireAuth, authLimiter, asyncHandler(async (req, res) => {
  const d = z.object({ currentPassword: z.string().min(1), newPassword: z.string().min(8).max(100) }).parse(req.body);
  const [u] = await query('SELECT password_hash FROM users WHERE id=?', [uid(req)]);
  if (!u || !(await bcrypt.compare(d.currentPassword, u.password_hash))) throw new HttpError(401, 'Senha atual incorreta');
  await exec('UPDATE users SET password_hash=? WHERE id=?', [await bcrypt.hash(d.newPassword, 12), uid(req)]);
  res.json({ ok: true });
}));

export default router;
