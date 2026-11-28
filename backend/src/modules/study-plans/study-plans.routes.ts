import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { exec, query, withTx } from '../../config/db';
import { requireAuth } from '../../middleware/auth';
import { asyncHandler, HttpError, uid } from '../../utils/http';
import { studyContent } from '../ai/analysis.service';

const router = Router();
router.use(requireAuth);
const heavy = rateLimit({ windowMs: 60 * 1000, limit: 5, standardHeaders: true, legacyHeaders: false, message: { error: 'Muitas requisições. Aguarde um minuto.' } });

const addDays = (d: number) => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10);

router.post('/generate', heavy, asyncHandler(async (req, res) => {
  const u = uid(req);
  const [{ n }] = await query('SELECT COUNT(*) n FROM job_analysis WHERE user_id=? AND match_score>=40', [u]);
  if (!n) throw new HttpError(422, 'Analise algumas vagas com IA primeiro: o plano usa os requisitos que faltam nas vagas analisadas.');

  // Frequência calculada no banco (sem IA): quantas análises apontam cada tecnologia como faltante
  const missing = await query(
    `SELECT jt.skill AS skill, COUNT(*) AS freq FROM job_analysis a,
       JSON_TABLE(a.result, '$.missingSkills[*]' COLUMNS (skill VARCHAR(80) PATH '$')) jt
     WHERE a.user_id=? AND a.match_score>=40 GROUP BY jt.skill ORDER BY freq DESC LIMIT 8`, [u]);
  if (!missing.length) throw new HttpError(422, 'Nenhuma lacuna encontrada nas vagas analisadas. Bom sinal!');

  const content = await studyContent(u, missing);
  const byTech = new Map(content.items.map((i) => [i.technology.toLowerCase(), i]));

  const planId = await withTx(async (c) => {
    const [r] = (await c.query('INSERT INTO study_plans (user_id, title, analyses_considered) VALUES (?,?,?)', [u, `Plano de estudos — ${new Date().toISOString().slice(0, 10)}`, n])) as any;
    let offset = 0;
    for (const m of missing as { skill: string; freq: number }[]) {
      const ratio = m.freq / n;
      const priority = ratio >= 0.3 ? 'alta' : ratio >= 0.15 ? 'media' : 'baixa';
      const ai = byTech.get(m.skill.toLowerCase());
      const weeks = ai?.estimatedWeeks ?? 2;
      await c.query(
        `INSERT INTO study_plan_items (plan_id, technology, priority, reason, frequency, content, target_date) VALUES (?,?,?,?,?,?,?)`,
        [r.insertId, m.skill, priority, ai?.reason || `Exigida em ${m.freq} de ${n} vagas analisadas.`, m.freq,
         JSON.stringify({ resources: ai?.resources ?? [], exercises: ai?.exercises ?? [], project: ai?.project ?? '', estimatedWeeks: weeks }), addDays(offset + weeks * 7)]
      );
      offset += weeks * 7;
    }
    return r.insertId as number;
  });
  res.status(201).json({ id: planId });
}));

router.get('/', asyncHandler(async (req, res) => {
  const plans = await query('SELECT id, title, analyses_considered, created_at FROM study_plans WHERE user_id=? ORDER BY id DESC LIMIT 10', [uid(req)]);
  const out = [];
  for (const p of plans) {
    const items = await query('SELECT * FROM study_plan_items WHERE plan_id=? ORDER BY FIELD(priority,\'alta\',\'media\',\'baixa\'), frequency DESC', [p.id]);
    out.push({ id: p.id, title: p.title, analysesConsidered: p.analyses_considered, createdAt: p.created_at,
      items: items.map((i) => ({ id: i.id, technology: i.technology, priority: i.priority, reason: i.reason, frequency: i.frequency, content: i.content, progress: i.progress, status: i.status, startedAt: i.started_at, targetDate: i.target_date })) });
  }
  res.json(out);
}));

router.patch('/items/:id(\\d+)', asyncHandler(async (req, res) => {
  const d = z.object({ progress: z.number().int().min(0).max(100).optional(), status: z.enum(['pendente', 'em_andamento', 'concluido']).optional() }).parse(req.body);
  const [it] = await query(`SELECT i.id FROM study_plan_items i JOIN study_plans p ON p.id=i.plan_id WHERE i.id=? AND p.user_id=?`, [Number(req.params.id), uid(req)]);
  if (!it) throw new HttpError(404, 'Item não encontrado');
  let { progress, status } = d;
  if (progress === 100) status = 'concluido';
  else if (progress && progress > 0 && !status) status = 'em_andamento';
  await exec(`UPDATE study_plan_items SET progress=COALESCE(?, progress), status=COALESCE(?, status),
    started_at = IF(? = 'em_andamento' AND started_at IS NULL, CURDATE(), started_at) WHERE id=?`, [progress ?? null, status ?? null, status ?? null, it.id]);
  res.json({ ok: true });
}));

export default router;
