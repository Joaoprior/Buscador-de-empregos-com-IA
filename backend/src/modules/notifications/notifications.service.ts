import { env } from '../../config/env';
import { exec, query } from '../../config/db';
import { HttpError, msg } from '../../utils/http';

export async function telegramSend(chatId: string, text: string): Promise<void> {
  if (!env.TELEGRAM_BOT_TOKEN) throw new HttpError(503, 'Telegram não configurado: defina TELEGRAM_BOT_TOKEN no .env');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const res = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: 'POST', signal: ctrl.signal, headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text: text.slice(0, 4000), disable_web_page_preview: true }),
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { description?: string };
      throw new Error(`Telegram HTTP ${res.status}${body.description ? `: ${body.description}` : ''}`);
    }
  } finally {
    clearTimeout(timer);
  }
}

/** Cria a notificação. Retorna false se já existia (dedupe_key único por usuário) => nunca notifica duas vezes. */
export async function createNotification(
  userId: number,
  n: { type: string; title: string; body: string; jobId?: number | null; dedupeKey: string }
): Promise<boolean> {
  const tg = await query(
    `SELECT 1 FROM telegram_integrations t LEFT JOIN automation_settings s ON s.user_id=t.user_id
     WHERE t.user_id=? AND t.enabled=1 AND COALESCE(s.notify_telegram,1)=1`, [userId]);
  const res = await exec(
    `INSERT IGNORE INTO notifications (user_id, type, title, body, job_id, dedupe_key, telegram_status) VALUES (?,?,?,?,?,?,?)`,
    [userId, n.type, n.title.slice(0, 200), n.body, n.jobId ?? null, n.dedupeKey.slice(0, 120), tg.length ? 'pending' : 'none']
  );
  return res.affectedRows === 1;
}

/** Envia ao Telegram as notificações pendentes (máx. 3 tentativas cada). Idempotente. */
export async function dispatchPending(): Promise<{ sent: number; failed: number }> {
  const rows = await query(
    `SELECT n.id, n.title, n.body, t.chat_id FROM notifications n
     JOIN telegram_integrations t ON t.user_id=n.user_id AND t.enabled=1
     WHERE n.telegram_status IN ('pending','failed') AND n.telegram_attempts < 3 ORDER BY n.id LIMIT 50`);
  let sent = 0, failed = 0;
  for (const r of rows) {
    try {
      await telegramSend(r.chat_id, `${r.title}\n\n${r.body}`);
      await exec(`UPDATE notifications SET telegram_status='sent', sent_at=NOW(), telegram_error=NULL, telegram_attempts=telegram_attempts+1 WHERE id=?`, [r.id]);
      sent++;
    } catch (e) {
      await exec(`UPDATE notifications SET telegram_status='failed', telegram_error=?, telegram_attempts=telegram_attempts+1 WHERE id=?`, [msg(e).slice(0, 300), r.id]);
      failed++;
    }
  }
  return { sent, failed };
}

const MODE: Record<string, string> = { remote: 'Remoto', hybrid: 'Híbrido', onsite: 'Presencial' };

export function jobAlertBody(job: { title: string; company: string; work_mode: string | null; url: string }, a: { matchScore: number; matchedSkills: string[]; missingSkills: string[]; applicationRecommendation: string }): string {
  return [
    `Cargo: ${job.title}`, `Empresa: ${job.company}`, `Compatibilidade: ${a.matchScore}%`, `Modalidade: ${job.work_mode ? MODE[job.work_mode] : 'não informada'}`, '',
    `Você possui: ${a.matchedSkills.join(', ') || '—'}`, `Pontos a desenvolver: ${a.missingSkills.join(', ') || '—'}`, '',
    `Recomendação: ${a.applicationRecommendation}`, `Link: ${job.url}`,
  ].join('\n');
}
