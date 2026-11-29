import type { AppStatus, Level, WorkMode } from '../types';

export const STATUS_LABEL: Record<AppStatus, string> = {
  interessado: 'Interessado', salvo: 'Salvo', quero_candidatar: 'Quero me candidatar', candidatado: 'Candidatado',
  teste_tecnico: 'Teste técnico', entrevista: 'Entrevista', aprovado: 'Aprovado', rejeitado: 'Rejeitado', encerrado: 'Encerrado',
};
export const MODE_LABEL: Record<WorkMode, string> = { remote: 'Remoto', hybrid: 'Híbrido', onsite: 'Presencial' };
export const LEVEL_LABEL: Record<Level, string> = { estagio: 'Estágio', junior: 'Júnior', pleno: 'Pleno', senior: 'Sênior' };
export const SKILL_LEVEL_LABEL = { declared: 'Declarada', practiced: 'Praticada', proven: 'Comprovada' } as const;

export function formatDate(s: string | null | undefined): string {
  if (!s) return '—';
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  const d = new Date(s);
  return isNaN(d.getTime()) ? '—' : d.toLocaleDateString('pt-BR');
}
export const formatDateTime = (s: string) => new Date(s).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

export function formatSalary(min: number | null, max: number | null, cur: string | null): string | null {
  if (!min && !max) return null;
  const f = (n: number) => n.toLocaleString('pt-BR');
  const c = cur ? `${cur} ` : '';
  return min && max ? `${c}${f(min)} – ${f(max)}` : `${c}${f((min ?? max) as number)}`;
}
export const toLocalInput = (d = new Date()) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

/** Aceita o identificador ou a URL da página de carreiras (Greenhouse/Lever) e devolve só o identificador. */
export function normalizeSlug(input: string): string {
  const raw = input.trim();
  const forParam = raw.match(/[?&]for=([^&#\s]+)/i);
  const m = raw.match(/^(?:https?:\/\/)?(?:[a-z0-9-]+\.)*(?:greenhouse\.io|lever\.co)\/(?:embed\/job_board\?for=)?([^/?#\s]+)/i);
  return (forParam?.[1] ?? m?.[1] ?? raw).toLowerCase();
}
