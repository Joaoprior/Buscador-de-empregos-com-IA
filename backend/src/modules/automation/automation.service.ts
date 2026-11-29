import { z } from 'zod';
import { exec, query } from '../../config/db';
import { DEFAULT_SOURCES, PROVIDER_NAMES } from '../../providers';
import { isValidSlug, normalizeSlug } from '../../providers/slugs';
import { HttpError, msg } from '../../utils/http';
import { analyzeJob } from '../ai/analysis.service';
import { getJobRow, searchAndStore } from '../jobs/jobs.service';
import { createNotification, jobAlertBody } from '../notifications/notifications.service';
import { getProfile } from '../profile/profile.service';

const strs = z.array(z.string().trim().min(1).max(100)).max(30).default([]);
// Identificadores de empresas: aceita o slug ou a URL da página de carreiras e guarda só o slug (sem repetidos).
const slugs = z.array(z.string().trim().transform(normalizeSlug).pipe(z.string().refine(isValidSlug, 'identificador inválido: use letras, números, hífen, ponto ou underline')))
  .max(30).default([]).transform((a) => [...new Set(a.map((x) => x.toLowerCase()))]);
export const settingsSchema = z.object({
  enabled: z.boolean().default(false),
  frequencyHours: z.number().int().min(1).max(168).default(24),
  keywords: strs, roles: strs, locations: strs,
  workModes: z.array(z.enum(['remote', 'hybrid', 'onsite'])).default([]),
  sources: z.array(z.enum(PROVIDER_NAMES)).default([...DEFAULT_SOURCES]),
  greenhouseTokens: slugs,
  leverSites: slugs,
  levels: z.array(z.enum(['estagio', 'junior', 'pleno', 'senior'])).default([]),
  brazilOnly: z.boolean().default(false),
  minMatch: z.number().int().min(0).max(100).default(60),
  maxAnalyze: z.number().int().min(1).max(50).default(10),
  notifyTelegram: z.boolean().default(true),
  notifyMinMatch: z.number().int().min(0).max(100).default(80),
});
export type Settings = z.infer<typeof settingsSchema>;

export async function getSettings(userId: number): Promise<Settings> {
  const [r] = await query('SELECT * FROM automation_settings WHERE user_id=?', [userId]);
  if (!r) return settingsSchema.parse({});
  return {
    enabled: Boolean(r.enabled), frequencyHours: r.frequency_hours, keywords: r.keywords ?? [], roles: r.roles ?? [],
    locations: r.locations ?? [], workModes: r.work_modes ?? [],
    // descarta fontes que não existem mais (ex.: arbeitnow) caso ainda estejam salvas
    sources: ((r.sources ?? DEFAULT_SOURCES) as string[]).filter((n) => PROVIDER_NAMES.includes(n)),
    greenhouseTokens: r.greenhouse_tokens ?? [], leverSites: r.lever_sites ?? [], levels: r.levels ?? [], brazilOnly: Boolean(r.brazil_only),
    minMatch: r.min_match, maxAnalyze: r.max_analyze, notifyTelegram: Boolean(r.notify_telegram), notifyMinMatch: r.notify_min_match,
  };
}

export async function saveSettings(userId: number, s: Settings) {
  await exec(
    `INSERT INTO automation_settings (user_id, enabled, frequency_hours, keywords, roles, locations, work_modes, sources, greenhouse_tokens, lever_sites, levels, brazil_only, min_match, max_analyze, notify_telegram, notify_min_match)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
     ON DUPLICATE KEY UPDATE enabled=VALUES(enabled), frequency_hours=VALUES(frequency_hours), keywords=VALUES(keywords), roles=VALUES(roles),
       locations=VALUES(locations), work_modes=VALUES(work_modes), sources=VALUES(sources),
       greenhouse_tokens=VALUES(greenhouse_tokens), lever_sites=VALUES(lever_sites), levels=VALUES(levels), brazil_only=VALUES(brazil_only), min_match=VALUES(min_match),
       max_analyze=VALUES(max_analyze), notify_telegram=VALUES(notify_telegram), notify_min_match=VALUES(notify_min_match)`,
    [userId, s.enabled, s.frequencyHours, JSON.stringify(s.keywords), JSON.stringify(s.roles), JSON.stringify(s.locations),
     JSON.stringify(s.workModes), JSON.stringify(s.sources),
     JSON.stringify(s.greenhouseTokens), JSON.stringify(s.leverSites), JSON.stringify(s.levels), s.brazilOnly, s.minMatch, s.maxAnalyze, s.notifyTelegram, s.notifyMinMatch]
  );
}

/** Configuração de busca salva pelo usuário (identificadores de empresas, nível e Brasil) — usada em buscas manuais e automáticas. */
export function searchConfig(s: Settings) {
  return { greenhouseTokens: s.greenhouseTokens, leverSites: s.leverSites, levels: s.levels, brazilOnly: s.brazilOnly };
}

/** Pipeline: buscar -> normalizar/deduplicar -> filtrar -> analisar (IA) -> notificar -> registrar execução. */
export async function runForUser(userId: number, trigger: 'manual' | 'schedule') {
  await exec(`UPDATE automation_runs SET status='error', finished_at=NOW() WHERE user_id=? AND status='running' AND started_at < NOW() - INTERVAL 30 MINUTE`, [userId]);
  const running = await query('SELECT id FROM automation_runs WHERE user_id=? AND status=\'running\'', [userId]);
  if (running.length) throw new HttpError(409, 'Já existe uma execução em andamento para este usuário.');

  const run = await exec(`INSERT INTO automation_runs (user_id, trigger_type, status) VALUES (?,?,'running')`, [userId, trigger]);
  const errors: string[] = [];
  let found = 0, inserted = 0, analyzed = 0, notified = 0;

  try {
    const s = await getSettings(userId);
    const profile = await getProfile(userId);
    const terms = [...new Set([...s.keywords, ...s.roles, ...profile.desiredRoles])].slice(0, 5);
    if (!terms.length) errors.push('Nenhuma palavra-chave/cargo configurado: defina em Automações ou no Perfil.');
    if (!s.sources.length) errors.push('Nenhuma fonte de vagas ativada: marque ao menos uma em Automações.');

    const newIds: number[] = [];
    for (const term of terms) {
      try {
        const rep = await searchAndStore({ q: term, location: s.locations[0], providers: s.sources, ...searchConfig(s) });
        found += rep.found; inserted += rep.inserted; newIds.push(...rep.newJobIds);
        rep.providers.filter((p) => p.status === 'error').forEach((p) => errors.push(`${p.name}: ${p.error}`));
        rep.providers.forEach((p) => (p.warnings ?? []).forEach((w) => errors.push(`${p.name}: ${w}`))); // falha parcial (ex.: uma empresa fora do ar)
      } catch (e) { errors.push(msg(e)); }
    }

    const candidates: number[] = [];
    if (newIds.length) {
      const rows = await query('SELECT id, work_mode FROM jobs WHERE id IN (?)', [newIds]);
      for (const r of rows) if (!s.workModes.length || !r.work_mode || s.workModes.includes(r.work_mode)) candidates.push(r.id);
    }

    for (const jobId of candidates.slice(0, s.maxAnalyze)) {
      try {
        const a = await analyzeJob(userId, jobId);
        analyzed++;
        if (a.matchScore >= s.notifyMinMatch) {
          const job = await getJobRow(jobId);
          if (job && (await createNotification(userId, {
            type: 'new_job', jobId, dedupeKey: `job:${jobId}`,
            title: 'AI JOB HUNTER — NOVA OPORTUNIDADE', body: jobAlertBody(job as any, a),
          }))) notified++;
        }
      } catch (e) {
        errors.push(msg(e));
        if (e instanceof HttpError && [429, 502, 503, 504].includes(e.status)) break; // IA indisponível/limite: para o lote
      }
    }

    const status = errors.length ? (analyzed || inserted ? 'partial' : 'error') : 'success';
    await exec(`UPDATE automation_runs SET status=?, jobs_found=?, jobs_new=?, jobs_analyzed=?, notified=?, errors=?, finished_at=NOW() WHERE id=?`,
      [status, found, inserted, analyzed, notified, JSON.stringify(errors.slice(0, 20)), run.insertId]);
    return { runId: run.insertId, status, found, new: inserted, analyzed, notified, errors };
  } catch (e) {
    await exec(`UPDATE automation_runs SET status='error', errors=?, finished_at=NOW() WHERE id=?`, [JSON.stringify([msg(e)]), run.insertId]);
    throw e;
  }
}

/** Usuários com automação ligada cuja última execução já passou da frequência configurada. */
export async function runDueUsers() {
  const due = await query(
    `SELECT s.user_id FROM automation_settings s WHERE s.enabled=1 AND NOT EXISTS (
       SELECT 1 FROM automation_runs r WHERE r.user_id=s.user_id AND r.started_at > NOW() - INTERVAL s.frequency_hours HOUR)`);
  const out: { userId: number; ok: boolean; error?: string }[] = [];
  for (const d of due) {
    try { await runForUser(d.user_id, 'schedule'); out.push({ userId: d.user_id, ok: true }); }
    catch (e) { out.push({ userId: d.user_id, ok: false, error: msg(e) }); }
  }
  return out;
}

export async function dailyReports() {
  const users = await query(`SELECT DISTINCT u.id, u.name FROM users u
    LEFT JOIN automation_settings s ON s.user_id=u.id LEFT JOIN telegram_integrations t ON t.user_id=u.id AND t.enabled=1
    WHERE s.enabled=1 OR t.user_id IS NOT NULL`);
  let created = 0;
  for (const u of users) {
    const [c] = await query(`SELECT
      (SELECT COUNT(*) FROM jobs WHERE first_seen_at >= NOW() - INTERVAL 1 DAY) newJobs,
      (SELECT COUNT(*) FROM job_analysis WHERE user_id=? AND match_score>=70 AND created_at >= NOW() - INTERVAL 1 DAY) goodMatches,
      (SELECT COUNT(*) FROM applications WHERE user_id=? AND status IN ('candidatado','teste_tecnico','entrevista')) inProgress,
      (SELECT COUNT(*) FROM interview_events e JOIN applications a ON a.id=e.application_id WHERE a.user_id=? AND e.scheduled_at BETWEEN NOW() AND NOW() + INTERVAL 2 DAY) interviews`, [u.id, u.id, u.id]);
    const top = await query(`SELECT j.title, j.company, a.match_score FROM job_analysis a JOIN jobs j ON j.id=a.job_id
      WHERE a.user_id=? AND a.created_at >= NOW() - INTERVAL 1 DAY ORDER BY a.match_score DESC LIMIT 3`, [u.id]);
    const body = [
      `Vagas novas (24h): ${c.newJobs}`, `Boas compatibilidades (≥70%): ${c.goodMatches}`, `Processos em andamento: ${c.inProgress}`,
      `Entrevistas nas próximas 48h: ${c.interviews}`,
      ...(top.length ? ['', 'Melhores oportunidades:', ...top.map((t) => `• ${t.title} — ${t.company} (${t.match_score}%)`)] : []),
    ].join('\n');
    const day = new Date().toISOString().slice(0, 10);
    if (await createNotification(u.id, { type: 'daily_report', title: 'AI JOB HUNTER — RELATÓRIO DIÁRIO', body, dedupeKey: `daily:${day}` })) created++;
  }
  return { created };
}

export async function checkReminders() {
  let created = 0;
  const due = await query(`SELECT id, user_id, text FROM reminders WHERE done=0 AND notified_at IS NULL AND due_at <= NOW()`);
  for (const r of due) {
    if (await createNotification(r.user_id, { type: 'reminder', title: 'AI JOB HUNTER — LEMBRETE', body: r.text, dedupeKey: `reminder:${r.id}` })) created++;
    await exec('UPDATE reminders SET notified_at=NOW() WHERE id=?', [r.id]);
  }
  const events = await query(`SELECT e.id, a.user_id, a.job_title, a.company, e.kind, e.scheduled_at FROM interview_events e
    JOIN applications a ON a.id=e.application_id WHERE e.scheduled_at BETWEEN NOW() AND NOW() + INTERVAL 24 HOUR`);
  for (const e of events) {
    if (await createNotification(e.user_id, { type: 'interview', title: 'AI JOB HUNTER — ENTREVISTA PRÓXIMA',
      body: `${e.kind}: ${e.job_title} — ${e.company}\nQuando: ${new Date(e.scheduled_at).toISOString()} (UTC)`, dedupeKey: `interview:${e.id}` })) created++;
  }
  const stale = await query(`SELECT id, user_id, job_title, company FROM applications WHERE status='candidatado' AND updated_at < NOW() - INTERVAL 7 DAY`);
  for (const a of stale) {
    const week = new Date().toISOString().slice(0, 4) + 'w' + Math.floor(Date.now() / (7 * 864e5));
    if (await createNotification(a.user_id, { type: 'follow_up', title: 'AI JOB HUNTER — FOLLOW-UP',
      body: `Sem atualização há 7+ dias: ${a.job_title} — ${a.company}. Que tal fazer um follow-up?`, dedupeKey: `stale:${a.id}:${week}` })) created++;
  }
  const savedOld = await query(`SELECT s.user_id, j.id, j.title, j.company FROM saved_jobs s JOIN jobs j ON j.id=s.job_id
    WHERE s.created_at < NOW() - INTERVAL 5 DAY AND NOT EXISTS (SELECT 1 FROM applications a WHERE a.user_id=s.user_id AND a.job_id=s.job_id) LIMIT 100`);
  for (const s of savedOld) {
    if (await createNotification(s.user_id, { type: 'saved_job', title: 'AI JOB HUNTER — VAGA SALVA SEM CANDIDATURA',
      body: `${s.title} — ${s.company}`, jobId: s.id, dedupeKey: `saved:${s.id}` })) created++;
  }
  return { created };
}
