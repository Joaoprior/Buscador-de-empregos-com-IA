
import { Router } from 'express';
import { query } from '../../config/db';
import { requireAuth } from '../../middleware/auth';
import { asyncHandler, uid } from '../../utils/http';
import { jobDto } from '../jobs/jobs.service';

const router = Router();
router.use(requireAuth);

const JOB_COLS = `j.id, j.source, j.title, j.company, j.location, j.work_mode, j.level, j.contract_type, j.posted_at, j.url, j.salary_min, j.salary_max,
  j.currency, j.techs, j.first_seen_at, a.match_score, a.match_level, (s.user_id IS NOT NULL) AS saved, (j.first_seen_at >= NOW() - INTERVAL 7 DAY) AS is_new`;

const JOIN = `FROM jobs j LEFT JOIN job_analysis a ON a.job_id=j.id AND a.user_id=? LEFT JOIN saved_jobs s ON s.job_id=j.id AND s.user_id=?`;

// Converte as tecnologias armazenadas no banco em uma lista.
function parseTechs(value: unknown): string[] {
  if (!value) return [];

  let parsed: unknown = value;

  if (typeof value === 'string') {
    try {
      parsed = JSON.parse(value);
    } catch {
      parsed = value.split(',');
    }
  }

  if (typeof parsed === 'string') {
    return parsed.split(',').map((tech) => tech.trim()).filter(Boolean);
  }

  if (!Array.isArray(parsed)) return [];

  return parsed
    .map((tech) => {
      if (typeof tech === 'string') return tech.trim();

      if (tech && typeof tech === 'object') {
        const item = tech as Record<string, unknown>;
        return String(item.name ?? item.tech ?? item.value ?? '').trim();
      }

      return '';
    })
    .filter(Boolean);
}

router.get('/', asyncHandler(async (req, res) => {
  const u = uid(req);

  const [c] = await query(`SELECT
    (SELECT COUNT(*) FROM jobs) totalJobs,
    (SELECT COUNT(*) FROM jobs WHERE first_seen_at >= NOW() - INTERVAL 7 DAY) newJobs,
    (SELECT COUNT(*) FROM saved_jobs WHERE user_id=?) savedJobs,
    (SELECT COUNT(*) FROM applications WHERE user_id=? AND status IN ('candidatado','teste_tecnico','entrevista','aprovado','rejeitado','encerrado')) sent,
    (SELECT COUNT(*) FROM applications WHERE user_id=? AND status='entrevista') interviews,
    (SELECT COUNT(*) FROM applications WHERE user_id=? AND status IN ('candidatado','teste_tecnico','entrevista')) inProgress,
    (SELECT COUNT(*) FROM applications WHERE user_id=? AND status IN ('teste_tecnico','entrevista','aprovado','rejeitado')) responded,
    (SELECT COUNT(*) FROM job_analysis WHERE user_id=? AND match_score>=70) recommended`,
    [u, u, u, u, u, u]
  );

  const [
    timeline,
    byStatus,
    techRows,
    recentJobs,
    bestJobs,
    [lastRun],
    reminders,
    stale,
    savedOld,
    activity
  ] = await Promise.all([
    query(`SELECT DATE_FORMAT(COALESCE(applied_at, DATE(created_at)), '%Y-%m-%d') AS d, COUNT(*) AS total
      FROM applications
      WHERE user_id=? AND status NOT IN ('interessado','salvo','quero_candidatar')
      AND COALESCE(applied_at, DATE(created_at)) >= CURDATE() - INTERVAL 30 DAY
      GROUP BY d ORDER BY d`, [u]),

    query('SELECT status, COUNT(*) AS total FROM applications WHERE user_id=? GROUP BY status', [u]),

    // Busca as tecnologias sem utilizar JSON_TABLE.
    query(`SELECT techs FROM jobs WHERE techs IS NOT NULL AND techs <> ''`),

    query(`SELECT ${JOB_COLS}, LEFT(j.description, 300) AS summary
      ${JOIN} ORDER BY j.first_seen_at DESC, j.id DESC LIMIT 5`, [u, u]),

    query(`SELECT ${JOB_COLS}, LEFT(j.description, 300) AS summary
      ${JOIN} WHERE a.match_score IS NOT NULL
      ORDER BY a.match_score DESC LIMIT 5`, [u, u]),

    query(`SELECT status, trigger_type, jobs_found, jobs_new, jobs_analyzed, notified, errors, started_at, finished_at
      FROM automation_runs WHERE user_id=? ORDER BY id DESC LIMIT 1`, [u]),

    query(`SELECT id, text, due_at FROM reminders
      WHERE user_id=? AND done=0 AND due_at <= NOW() + INTERVAL 2 DAY
      ORDER BY due_at LIMIT 5`, [u]),

    query(`SELECT id, job_title, company FROM applications
      WHERE user_id=? AND status='candidatado'
      AND updated_at < NOW() - INTERVAL 7 DAY LIMIT 5`, [u]),

    query(`SELECT j.id, j.title FROM saved_jobs s
      JOIN jobs j ON j.id=s.job_id
      WHERE s.user_id=? AND s.created_at < NOW() - INTERVAL 5 DAY
      AND NOT EXISTS (
        SELECT 1 FROM applications a
        WHERE a.user_id=s.user_id AND a.job_id=s.job_id
      ) LIMIT 5`, [u]),

    query(`SELECT a.job_title, a.company, h.from_status, h.to_status, h.created_at
      FROM application_history h
      JOIN applications a ON a.id=h.application_id
      WHERE a.user_id=? ORDER BY h.id DESC LIMIT 8`, [u])
  ]);

  // Conta quantas vagas mencionam cada tecnologia.
  const techCounts = new Map<string, { tech: string; total: number }>();

  for (const row of techRows) {
    const uniqueTechs = new Set(
      parseTechs(row.techs).map((tech) => tech.trim()).filter(Boolean)
    );

    for (const tech of uniqueTechs) {
      const key = tech.toLowerCase();
      const existing = techCounts.get(key);

      if (existing) {
        existing.total++;
      } else {
        techCounts.set(key, { tech, total: 1 });
      }
    }
  }

  const byTech = Array.from(techCounts.values())
    .sort((a, b) => b.total - a.total)
    .slice(0, 10);

  const alerts = [
    ...reminders.map((r) => ({
      type: 'reminder',
      text: r.text,
      dueAt: r.due_at
    })),

    ...stale.map((a) => ({
      type: 'follow_up',
      text: `Sem atualização há 7+ dias: ${a.job_title} — ${a.company}`
    })),

    ...savedOld.map((j) => ({
      type: 'saved_job',
      text: `Vaga salva sem candidatura: ${j.title}`,
      jobId: j.id
    }))
  ];

  res.json({
    stats: {
      totalJobs: c.totalJobs,
      newJobs: c.newJobs,
      savedJobs: c.savedJobs,
      applicationsSent: c.sent,
      interviews: c.interviews,
      inProgress: c.inProgress,
      recommended: c.recommended,
      returnRate: c.sent
        ? Math.round((c.responded / c.sent) * 100)
        : 0
    },

    charts: {
      applicationsTimeline: timeline.map((r) => ({
        date: r.d,
        total: r.total
      })),

      applicationsByStatus: byStatus.map((r) => ({
        status: r.status,
        total: r.total
      })),

      jobsByTech: byTech.map((r) => ({
        tech: r.tech,
        total: r.total
      }))
    },

    recentJobs: recentJobs.map(jobDto),
    bestJobs: bestJobs.map(jobDto),

    automation: lastRun
      ? {
          status: lastRun.status,
          trigger: lastRun.trigger_type,
          found: lastRun.jobs_found,
          new: lastRun.jobs_new,
          analyzed: lastRun.jobs_analyzed,
          notified: lastRun.notified,
          errors: lastRun.errors ?? [],
          startedAt: lastRun.started_at,
          finishedAt: lastRun.finished_at
        }
      : null,

    alerts,

    recentActivity: activity.map((a) => ({
      jobTitle: a.job_title,
      company: a.company,
      from: a.from_status,
      to: a.to_status,
      at: a.created_at
    }))
  });
}));

export default router;