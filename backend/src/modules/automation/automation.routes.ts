import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { query } from '../../config/db';
import { requireAuth, requireService } from '../../middleware/auth';
import { asyncHandler, uid } from '../../utils/http';
import { dispatchPending } from '../notifications/notifications.service';
import { checkReminders, dailyReports, getSettings, runDueUsers, runForUser, saveSettings, settingsSchema } from './automation.service';

export const automationRouter = Router();
automationRouter.use(requireAuth);
const heavy = rateLimit({ windowMs: 60 * 1000, limit: 3, standardHeaders: true, legacyHeaders: false, message: { error: 'Aguarde antes de executar novamente.' } });

automationRouter.get('/settings', asyncHandler(async (req, res) => res.json(await getSettings(uid(req)))));
automationRouter.put('/settings', asyncHandler(async (req, res) => {
  await saveSettings(uid(req), settingsSchema.parse(req.body));
  res.json(await getSettings(uid(req)));
}));
automationRouter.post('/run', heavy, asyncHandler(async (req, res) => res.json(await runForUser(uid(req), 'manual'))));
automationRouter.get('/runs', asyncHandler(async (req, res) => {
  const rows = await query('SELECT * FROM automation_runs WHERE user_id=? ORDER BY id DESC LIMIT 30', [uid(req)]);
  const s = await getSettings(uid(req));
  const last = rows[0];
  res.json({
    enabled: s.enabled,
    lastRunAt: last?.started_at ?? null,
    nextRunAt: s.enabled && last ? new Date(new Date(last.started_at).getTime() + s.frequencyHours * 3600e3).toISOString() : null,
    runs: rows.map((r) => ({ id: r.id, trigger: r.trigger_type, status: r.status, found: r.jobs_found, new: r.jobs_new, analyzed: r.jobs_analyzed, notified: r.notified, errors: r.errors ?? [], startedAt: r.started_at, finishedAt: r.finished_at })),
  });
}));

// Endpoints chamados pelo n8n (header x-service-token). Toda a regra de negócio fica aqui; o n8n só agenda e aciona.
export const internalRouter = Router();
internalRouter.use(requireService);
internalRouter.post('/automation/run-due', asyncHandler(async (_req, res) => res.json({ results: await runDueUsers() })));
internalRouter.post('/reports/daily', asyncHandler(async (_req, res) => res.json(await dailyReports())));
internalRouter.post('/reminders/check', asyncHandler(async (_req, res) => res.json(await checkReminders())));
internalRouter.post('/notifications/dispatch', asyncHandler(async (_req, res) => res.json(await dispatchPending())));
