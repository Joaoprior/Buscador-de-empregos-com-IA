import type { JobLevel, NormalizedJob } from './types';

const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

// ---------- Nível ----------
/** Sinais de senioridade que o detectLevel não cobre (coordenação, gerência, liderança etc.). */
export function isSeniorTitle(title: string): boolean {
  const t = fold(title);
  return /\b(senior|sr\.?|pleno|mid|middle|especialista|specialist|coordenador(?:a)?|coordinator|gerente|manager|lider|lead|head|diretor(?:a)?|director|staff|principal|arquiteto|arquiteta|architect|iii|iv)\b|\bpl\b(?!\/)/.test(t);
}

/** Com filtro de nível ativo: mantém só os níveis escolhidos; título sem nível explícito só passa se não tiver sinal de senioridade. */
export function matchesLevels(job: Pick<NormalizedJob, 'level' | 'title'>, levels: JobLevel[]): boolean {
  if (!levels.length) return true;
  if (job.level) return levels.includes(job.level);
  if (isSeniorTitle(job.title)) return levels.includes('senior');
  return true;
}

// ---------- Brasil ----------
const BR_WORDS = /\b(brasil|brazil|brasileir[oa]s?|brazilian)\b/;
const BR_CITIES = /\b(sao paulo|rio de janeiro|belo horizonte|curitiba|porto alegre|florianopolis|brasilia|campinas|recife|salvador|fortaleza|goiania|manaus|belem|vitoria|santos|joinville|londrina|ribeirao preto|uberlandia|osasco|barueri|guarulhos|sao bernardo)\b/;
const BR_DASH_UF = /\s-\s(sp|rj|mg|rs|pr|sc|ba|pe|ce|df|go|es|pa|am)\b/;
const WORLDWIDE = /\b(worldwide|anywhere|global|latam|latin america|south america|america latina)\b/;

export function isBrazilianJob(job: Pick<NormalizedJob, 'source' | 'location' | 'country' | 'workMode'>, opts: { adzunaCountry?: string } = {}): boolean {
  if (job.country) return job.country.toUpperCase() === 'BR';
  if (job.source === 'adzuna') return (opts.adzunaCountry ?? 'br').toLowerCase() === 'br'; // Adzuna já é consultada por país
  const loc = fold(job.location ?? '');
  if (BR_WORDS.test(loc) || BR_CITIES.test(loc) || BR_DASH_UF.test(loc)) return true;
  return job.workMode === 'remote' && WORLDWIDE.test(loc);
}

// ---------- Busca por texto (fontes sem busca no servidor: Greenhouse e Lever) ----------
const LEVEL_WORDS = new Set(['junior', 'jr', 'pleno', 'senior', 'sr', 'estagio', 'estagiario', 'estagiaria', 'trainee', 'intern', 'internship']);
const STOP = new Set(['de', 'da', 'do', 'das', 'dos', 'em', 'para', 'e', 'a', 'o', 'of', 'in', 'for', 'and', 'the', 'com', 'ou']);
const GROUPS: string[][] = [
  ['desenvolvedor', 'desenvolvedora', 'desenvolvimento', 'developer', 'development', 'dev', 'programador', 'programadora', 'engenheiro', 'engenheira', 'engineer', 'software'],
  ['analista', 'analyst'],
  ['suporte', 'support', 'helpdesk'],
  ['tecnico', 'tecnica', 'technical', 'technician'],
  ['sistemas', 'systems', 'system'],
  ['dados', 'data'],
  ['qualidade', 'quality', 'qa', 'teste', 'testing', 'tester'],
  ['assistente', 'assistant'],
];

const joinCompound = (t: string) => t.replace(/front[\s-]?end/g, 'frontend').replace(/back[\s-]?end/g, 'backend').replace(/full[\s-]?stack/g, 'fullstack');

function alternatives(term: string): string[] {
  for (const g of GROUPS) if (g.includes(term)) return g;
  return [term];
}

/** Todos os termos relevantes da busca (sem palavras de nível) precisam aparecer no título/tecnologias da vaga. */
export function matchesQuery(job: Pick<NormalizedJob, 'title' | 'techs'>, q?: string): boolean {
  if (!q?.trim()) return true;
  const terms = joinCompound(fold(q)).split(/[^a-z0-9+#.]+/).filter((t) => t.length > 1 && !STOP.has(t) && !LEVEL_WORDS.has(t));
  if (!terms.length) return true;
  const hay = joinCompound(fold(`${job.title} ${(job.techs ?? []).join(' ')}`));
  return terms.every((t) => alternatives(t).some((alt) => new RegExp(`(?:^|[^a-z0-9])${esc(alt)}`).test(hay)));
}

export function matchesLocation(job: Pick<NormalizedJob, 'location' | 'workMode'>, location?: string): boolean {
  const wanted = fold(location ?? '').trim();
  if (!wanted) return true;
  if (job.workMode === 'remote') return true;
  return fold(job.location ?? '').includes(wanted);
}
