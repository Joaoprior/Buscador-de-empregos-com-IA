import { Router } from 'express';
import { exec, query } from '../../config/db';
import { requireAuth } from '../../middleware/auth';
import { asyncHandler, uid } from '../../utils/http';

const router = Router();
router.use(requireAuth);

router.get('/', asyncHandler(async (req, res) => {
  const rows = await query('SELECT id, type, title, body, job_id, telegram_status, read_at, created_at FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT 100', [uid(req)]);
  const [{ unread }] = await query('SELECT COUNT(*) unread FROM notifications WHERE user_id=? AND read_at IS NULL', [uid(req)]);
  res.json({ unread, items: rows.map((n) => ({ id: n.id, type: n.type, title: n.title, body: n.body, jobId: n.job_id, telegramStatus: n.telegram_status, read: Boolean(n.read_at), createdAt: n.created_at })) });
}));
router.post('/read-all', asyncHandler(async (req, res) => {
  await exec('UPDATE notifications SET read_at=NOW() WHERE user_id=? AND read_at IS NULL', [uid(req)]);
  res.json({ ok: true });
}));
router.post('/:id(\\d+)/read', asyncHandler(async (req, res) => {
  await exec('UPDATE notifications SET read_at=NOW() WHERE id=? AND user_id=?', [Number(req.params.id), uid(req)]);
  res.json({ ok: true });
}));
export default router;
