import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { exec, query } from '../../config/db';
import { requireAuth } from '../../middleware/auth';
import { IDENTIFIER_PROVIDERS, PROVIDER_LABELS, PROVIDERS } from '../../providers';
import { canonicalTech } from '../../providers/normalize';
import { asyncHandler, HttpError, uid } from '../../utils/http';
import { analyzeJob, answerFeedback, generateInterviewPrep, getAnalysis, getInterviewPrep } from '../ai/analysis.service';
import { getSettings, searchConfig } from '../automation/automation.service';
import { getJobRow, jobDto, searchAndStore } from './jobs.service';

const router = Router();
router.use(requireAuth);
const heavy = rateLimit({ windowMs: 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false, message: { error: 'Muitas requisições. Aguarde um minuto.' } });

const flag = z.enum(['true', 'false']).transform((v) => v === 'true');
const filters = z.object({
  q: z.string().trim().max(100).optional(), company: z.string().trim().max(100).optional(),
  location: z.string().trim().max(100).optional(), mode: z.enum(['remote', 'hybrid', 'onsite']).optional(),
  level: z.enum(['estagio', 'junior', 'pleno', 'senior']).optional(), source: z.string().max(30).optional(),
  sinceDays: z.coerce.number().int().min(1).max(365).optional(), techs: z.string().max(300).optional(),
  minSalary: z.coerce.number().int().min(0).optional(), minMatch: z.coerce.number().int().min(0).max(100).optional(),
  onlySaved: flag.optional(), onlyNew: flag.optional(),
  page: z.coerce.number().int().min(1).default(1), pageSize: z.coerce.number().int().min(1).max(50).default(20),
});

router.get('/providers', (_req, res) => {
  res.json(PROVIDERS.map((p) => ({
    name: p.name, label: PROVIDER_LABELS[p.name] ?? p.name, configured: p.isConfigured(),
    requiresIdentifiers: (IDENTIFIER_PROVIDERS as readonly string[]).includes(p.name),
  })));
});

router.get('/', asyncHandler(async (req, res) => {
  const f = filters.parse(req.query);
  const where: string[] = ['1=1'];
  const params: unknown[] = [];
  if (f.q) { const l = `%${f.q}%`; where.push('(j.title LIKE ? OR j.company LIKE ? OR j.description LIKE ?)'); params.push(l, l, l); }
  if (f.company) { where.push('j.company LIKE ?'); params.push(`%${f.company}%`); }
  if (f.location) { where.push('j.location LIKE ?'); params.push(`%${f.location}%`); }
  if (f.mode) { where.push('j.work_mode = ?'); params.push(f.mode); }
  if (f.level) { where.push('j.level = ?'); params.push(f.level); }
  if (f.source) { where.push('j.source = ?'); params.push(f.source); }
  if (f.sinceDays) { where.push('j.posted_at >= NOW() - INTERVAL ? DAY'); params.push(f.sinceDays); }
  if (f.minSalary) { where.push('(j.salary_max >= ? OR j.salary_min >= ?)'); params.push(f.minSalary, f.minSalary); }
  if (f.minMatch !== undefined) { where.push('a.match_score >= ?'); params.push(f.minMatch); }
  if (f.onlySaved) where.push('s.user_id IS NOT NULL');
  if (f.onlyNew) where.push('j.first_seen_at >= NOW() - INTERVAL 7 DAY');
  for (const t of (f.techs ?? '').split(',').map((x) => x.trim()).filter(Boolean).slice(0, 8)) {
    where.push('JSON_CONTAINS(j.techs, JSON_QUOTE(?))'); params.push(canonicalTech(t));
  }
  const from = `FROM jobs j LEFT JOIN job_analysis a ON a.job_id=j.id AND a.user_id=? LEFT JOIN saved_jobs s ON s.job_id=j.id AND s.user_id=? WHERE ${where.join(' AND ')}`;
  const base = [uid(req), uid(req), ...params];
  const [{ total }] = await query(`SELECT COUNT(*) total ${from}`, base);
  const rows = await query(
    `SELECT j.id, j.source, j.title, j.company, j.location, j.work_mode, j.level, j.contract_type, j.posted_at, j.url, j.salary_min, j.salary_max,
       j.currency, j.techs, j.first_seen_at, LEFT(j.description, 400) AS summary, a.match_score, a.match_level,
       (s.user_id IS NOT NULL) AS saved, (j.first_seen_at >= NOW() - INTERVAL 7 DAY) AS is_new
     ${from} ORDER BY j.posted_at IS NULL, j.posted_at DESC, j.id DESC LIMIT ? OFFSET ?`,
    [...base, f.pageSize, (f.page - 1) * f.pageSize]
  );
  res.json({ items: rows.map(jobDto), page: f.page, pageSize: f.pageSize, total, totalPages: Math.ceil(total / f.pageSize) });
}));

router.post('/search', heavy, asyncHandler(async (req, res) => {
  const d = z.object({
    q: z.string().trim().max(100).optional(), location: z.string().trim().max(100).optional(),
    providers: z.array(z.string()).optional(), limit: z.number().int().min(1).max(100).optional(),
  }).parse(req.body);
  // Sem `providers` explícito, vale a seleção de fontes salva pelo usuário em Automações (mesma regra da busca automática).
  const s = await getSettings(uid(req));
  res.json(await searchAndStore({ ...d, providers: d.providers ?? s.sources, ...searchConfig(s) }));
}));

router.get('/:id(\\d+)', asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const job = await getJobRow(id);
  if (!job) throw new HttpError(404, 'Vaga não encontrada');
  const [saved] = await query('SELECT 1 FROM saved_jobs WHERE user_id=? AND job_id=?', [uid(req), id]);
  const [app] = await query('SELECT id, status FROM applications WHERE user_id=? AND job_id=?', [uid(req), id]);
  res.json({ job: { ...jobDto({ ...job, saved: Boolean(saved) }) }, analysis: await getAnalysis(uid(req), id), application: app ?? null, interviewPrep: await getInterviewPrep(uid(req), id) });
}));

router.post('/:id(\\d+)/save', asyncHandler(async (req, res) => {
  if (!(await getJobRow(Number(req.params.id)))) throw new HttpError(404, 'Vaga não encontrada');
  await exec('INSERT IGNORE INTO saved_jobs (user_id, job_id) VALUES (?,?)', [uid(req), Number(req.params.id)]);
  res.json({ saved: true });
}));
router.delete('/:id(\\d+)/save', asyncHandler(async (req, res) => {
  await exec('DELETE FROM saved_jobs WHERE user_id=? AND job_id=?', [uid(req), Number(req.params.id)]);
  res.json({ saved: false });
}));

router.post('/:id(\\d+)/analyze', heavy, asyncHandler(async (req, res) => {
  const force = z.object({ force: z.boolean().optional() }).parse(req.body ?? {}).force ?? false;
  res.json(await analyzeJob(uid(req), Number(req.params.id), force));
}));

router.post('/:id(\\d+)/interview-prep', heavy, asyncHandler(async (req, res) => {
  const force = z.object({ force: z.boolean().optional() }).parse(req.body ?? {}).force ?? false;
  res.json(await generateInterviewPrep(uid(req), Number(req.params.id), force));
}));

router.post('/:id(\\d+)/interview-prep/feedback', heavy, asyncHandler(async (req, res) => {
  const d = z.object({ question: z.string().trim().min(5).max(500), answer: z.string().trim().min(5).max(4000) }).parse(req.body);
  res.json(await answerFeedback(uid(req), Number(req.params.id), d.question, d.answer));
}));

export default router;
