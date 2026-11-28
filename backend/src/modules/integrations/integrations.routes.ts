import { Router } from 'express';
import { z } from 'zod';
import { env } from '../../config/env';
import { exec, query } from '../../config/db';
import { requireAuth } from '../../middleware/auth';
import { asyncHandler, HttpError, uid } from '../../utils/http';
import { telegramSend } from '../notifications/notifications.service';

const router = Router();
router.use(requireAuth);

router.get('/status', asyncHandler(async (req, res) => {
  const [tg] = await query('SELECT chat_id, enabled FROM telegram_integrations WHERE user_id=?', [uid(req)]);
  res.json({
    gemini: { configured: Boolean(env.GEMINI_API_KEY), model: env.GEMINI_MODEL },
    adzuna: { configured: Boolean(env.ADZUNA_APP_ID && env.ADZUNA_APP_KEY) },
    telegram: { botConfigured: Boolean(env.TELEGRAM_BOT_TOKEN), linked: Boolean(tg), enabled: tg ? Boolean(tg.enabled) : false },
  });
}));

router.put('/telegram', asyncHandler(async (req, res) => {
  const d = z.object({ chatId: z.string().trim().regex(/^-?\d{5,20}$/, 'chat_id deve ser numérico'), enabled: z.boolean().default(true) }).parse(req.body);
  await exec(`INSERT INTO telegram_integrations (user_id, chat_id, enabled) VALUES (?,?,?) ON DUPLICATE KEY UPDATE chat_id=VALUES(chat_id), enabled=VALUES(enabled)`, [uid(req), d.chatId, d.enabled]);
  res.json({ ok: true });
}));

router.delete('/telegram', asyncHandler(async (req, res) => {
  await exec('DELETE FROM telegram_integrations WHERE user_id=?', [uid(req)]);
  res.status(204).end();
}));

router.post('/telegram/test', asyncHandler(async (req, res) => {
  const [tg] = await query('SELECT chat_id FROM telegram_integrations WHERE user_id=?', [uid(req)]);
  if (!tg) throw new HttpError(400, 'Cadastre seu chat_id do Telegram primeiro');
  try { await telegramSend(tg.chat_id, 'AI JOB HUNTER — teste de notificação ✅'); }
  catch (e) { if (e instanceof HttpError) throw e; throw new HttpError(502, `Falha ao enviar: ${(e as Error).message}`); }
  res.json({ ok: true });
}));

export default router;
