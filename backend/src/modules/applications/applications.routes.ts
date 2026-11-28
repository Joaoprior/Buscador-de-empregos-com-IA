import { Router } from 'express';
import { z } from 'zod';
import { exec, query, withTx } from '../../config/db';
import { requireAuth } from '../../middleware/auth';
import { asyncHandler, HttpError, uid } from '../../utils/http';
import { getJobRow } from '../jobs/jobs.service';

const router = Router();
router.use(requireAuth);

export const STATUSES = ['interessado', 'salvo', 'quero_candidatar', 'candidatado', 'teste_tecnico', 'entrevista', 'aprovado', 'rejeitado', 'encerrado'] as const;
const status = z.enum(STATUSES);
const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const contact = z.object({ name: z.string().max(120), role: z.string().max(120).optional(), email: z.string().max(190).optional(), phone: z.string().max(40).optional() });

const createSchema = z.object({
  jobId: z.number().int().positive().optional(), jobTitle: z.string().trim().min(1).max(300).optional(), company: z.string().trim().min(1).max(200).optional(),
  url: z.string().url().max(1000).optional(), status: status.default('interessado'), appliedAt: dateStr.nullable().optional(),
  salaryOffered: z.number().int().nonnegative().nullable().optional(), notes: z.string().max(5000).nullable().optional(), contacts: z.array(contact).max(10).optional(),
});
const updateSchema = z.object({
  jobTitle: z.string().trim().min(1).max(300), company: z.string().trim().min(1).max(200), url: z.string().url().max(1000).nullable(),
  status, appliedAt: dateStr.nullable(), salaryOffered: z.number().int().nonnegative().nullable(), notes: z.string().max(5000).nullable(), contacts: z.array(contact).max(10),
}).partial();

const dto = (a: any) => ({
  id: a.id, jobId: a.job_id, jobTitle: a.job_title, company: a.company, url: a.url, status: a.status, position: a.position,
  appliedAt: a.applied_at, salaryOffered: a.salary_offered, notes: a.notes, contacts: a.contacts ?? [], isDemo: Boolean(a.is_demo),
  createdAt: a.created_at, updatedAt: a.updated_at,
});

async function owned(userId: number, id: number) {
  const [a] = await query('SELECT * FROM applications WHERE id=? AND user_id=?', [id, userId]);
  if (!a) throw new HttpError(404, 'Candidatura não encontrada');
  return a;
}

async function changeStatus(userId: number, id: number, to: (typeof STATUSES)[number], position?: number) {
  const cur = await owned(userId, id);
  await withTx(async (c) => {
    const [[maxRow]] = (await c.query('SELECT COALESCE(MAX(position), -1) AS m FROM applications WHERE user_id=? AND status=?', [userId, to])) as any;
    await c.query(`UPDATE applications SET status=?, position=?, applied_at = IF(? = 'candidatado' AND applied_at IS NULL, CURDATE(), applied_at) WHERE id=?`,
      [to, position ?? maxRow.m + 1, to, id]);
    if (cur.status !== to) await c.query('INSERT INTO application_history (application_id, from_status, to_status) VALUES (?,?,?)', [id, cur.status, to]);
  });
}

router.get('/', asyncHandler(async (req, res) => {
  const f = z.object({ status: status.optional(), q: z.string().max(100).optional() }).parse(req.query);
  const where = ['user_id=?']; const p: unknown[] = [uid(req)];
  if (f.status) { where.push('status=?'); p.push(f.status); }
  if (f.q) { where.push('(job_title LIKE ? OR company LIKE ?)'); p.push(`%${f.q}%`, `%${f.q}%`); }
  const rows = await query(`SELECT * FROM applications WHERE ${where.join(' AND ')} ORDER BY status, position, id`, p);
  res.json(rows.map(dto));
}));

router.get('/reminders', asyncHandler(async (req, res) => {
  const rows = await query(`SELECT r.id, r.text, r.due_at, r.done, r.application_id, a.job_title, a.company FROM reminders r
    LEFT JOIN applications a ON a.id=r.application_id WHERE r.user_id=? AND r.done=0 ORDER BY r.due_at LIMIT 100`, [uid(req)]);
  res.json(rows.map((r) => ({ id: r.id, text: r.text, dueAt: r.due_at, done: Boolean(r.done), applicationId: r.application_id, jobTitle: r.job_title, company: r.company })));
}));

router.patch('/reminders/:rid(\\d+)', asyncHandler(async (req, res) => {
  const d = z.object({ done: z.boolean() }).parse(req.body);
  await exec('UPDATE reminders SET done=? WHERE id=? AND user_id=?', [d.done, Number(req.params.rid), uid(req)]);
  res.json({ ok: true });
}));

router.post('/', asyncHandler(async (req, res) => {
  const d = createSchema.parse(req.body);
  let { jobTitle, company, url } = d;
  if (d.jobId) {
    const job = await getJobRow(d.jobId);
    if (!job) throw new HttpError(404, 'Vaga não encontrada');
    const [dup] = await query('SELECT id FROM applications WHERE user_id=? AND job_id=?', [uid(req), d.jobId]);
    if (dup) throw new HttpError(409, 'Esta vaga já está nas suas candidaturas', { id: dup.id });
    jobTitle ??= job.title; company ??= job.company; url ??= job.url;
  }
  if (!jobTitle || !company) throw new HttpError(400, 'Informe jobId ou cargo + empresa');
  const r = await exec(
    `INSERT INTO applications (user_id, job_id, job_title, company, url, status, applied_at, salary_offered, notes, contacts) VALUES (?,?,?,?,?,?,?,?,?,?)`,
    [uid(req), d.jobId ?? null, jobTitle, company, url ?? null, d.status, d.appliedAt ?? null, d.salaryOffered ?? null, d.notes ?? null, JSON.stringify(d.contacts ?? [])]
  );
  await exec('INSERT INTO application_history (application_id, from_status, to_status, note) VALUES (?,NULL,?,?)', [r.insertId, d.status, 'Criada']);
  await changeStatus(uid(req), r.insertId, d.status);
  res.status(201).json(dto(await owned(uid(req), r.insertId)));
}));

router.get('/:id(\\d+)', asyncHandler(async (req, res) => {
  const a = await owned(uid(req), Number(req.params.id));
  const [history, events, reminders] = await Promise.all([
    query('SELECT from_status, to_status, note, created_at FROM application_history WHERE application_id=? ORDER BY id DESC', [a.id]),
    query('SELECT id, scheduled_at, kind, location, notes FROM interview_events WHERE application_id=? ORDER BY scheduled_at', [a.id]),
    query('SELECT id, text, due_at, done FROM reminders WHERE application_id=? ORDER BY due_at', [a.id]),
  ]);
  res.json({
    ...dto(a),
    history: history.map((h) => ({ from: h.from_status, to: h.to_status, note: h.note, at: h.created_at })),
    events: events.map((e) => ({ id: e.id, scheduledAt: e.scheduled_at, kind: e.kind, location: e.location, notes: e.notes })),
    reminders: reminders.map((r) => ({ id: r.id, text: r.text, dueAt: r.due_at, done: Boolean(r.done) })),
  });
}));

router.put('/:id(\\d+)', asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  await owned(uid(req), id);
  const d = updateSchema.parse(req.body);
  const map: Record<string, string> = { jobTitle: 'job_title', company: 'company', url: 'url', appliedAt: 'applied_at', salaryOffered: 'salary_offered', notes: 'notes' };
  const sets: string[] = []; const p: unknown[] = [];
  for (const [k, col] of Object.entries(map)) if ((d as any)[k] !== undefined) { sets.push(`${col}=?`); p.push((d as any)[k]); }
  if (d.contacts !== undefined) { sets.push('contacts=?'); p.push(JSON.stringify(d.contacts)); }
  if (sets.length) await exec(`UPDATE applications SET ${sets.join(', ')} WHERE id=?`, [...p, id]);
  if (d.status) await changeStatus(uid(req), id, d.status);
  res.json(dto(await owned(uid(req), id)));
}));

// Drag & drop do Kanban
router.patch('/:id(\\d+)/status', asyncHandler(async (req, res) => {
  const d = z.object({ status, position: z.number().int().min(0).optional() }).parse(req.body);
  await changeStatus(uid(req), Number(req.params.id), d.status, d.position);
  res.json(dto(await owned(uid(req), Number(req.params.id))));
}));

router.delete('/:id(\\d+)', asyncHandler(async (req, res) => {
  await owned(uid(req), Number(req.params.id));
  await exec('DELETE FROM applications WHERE id=?', [Number(req.params.id)]);
  res.status(204).end();
}));

router.post('/:id(\\d+)/events', asyncHandler(async (req, res) => {
  await owned(uid(req), Number(req.params.id));
  const d = z.object({ scheduledAt: z.coerce.date(), kind: z.string().trim().max(60).default('Entrevista'), location: z.string().max(300).nullable().optional(), notes: z.string().max(3000).nullable().optional() }).parse(req.body);
  const r = await exec('INSERT INTO interview_events (application_id, scheduled_at, kind, location, notes) VALUES (?,?,?,?,?)', [Number(req.params.id), d.scheduledAt, d.kind, d.location ?? null, d.notes ?? null]);
  res.status(201).json({ id: r.insertId });
}));
router.delete('/:id(\\d+)/events/:eid(\\d+)', asyncHandler(async (req, res) => {
  await owned(uid(req), Number(req.params.id));
  await exec('DELETE FROM interview_events WHERE id=? AND application_id=?', [Number(req.params.eid), Number(req.params.id)]);
  res.status(204).end();
}));

router.post('/:id(\\d+)/reminders', asyncHandler(async (req, res) => {
  await owned(uid(req), Number(req.params.id));
  const d = z.object({ text: z.string().trim().min(1).max(300), dueAt: z.coerce.date() }).parse(req.body);
  const r = await exec('INSERT INTO reminders (user_id, application_id, text, due_at) VALUES (?,?,?,?)', [uid(req), Number(req.params.id), d.text, d.dueAt]);
  res.status(201).json({ id: r.insertId });
}));

export default router;
