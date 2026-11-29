// Greenhouse Job Board API (pública, leitura sem autenticação):
//   GET https://boards-api.greenhouse.io/v1/boards/{board_token}/jobs?content=true
//   GET https://boards-api.greenhouse.io/v1/boards/{board_token}            (nome da empresa)
// Docs: https://developers.greenhouse.io/job-board.html — a API não aceita filtros, então filtramos aqui.
import { fetchJson, mapSettled } from './http';
import { matchesLocation, matchesQuery } from './filters';
import { decodeHtmlEntities, detectLevel, detectWorkMode, extractTechs, stripHtml } from './normalize';
import { prettifySlug } from './slugs';
import type { JobProvider, NormalizedJob, SearchResult } from './types';

export interface GreenhouseJob {
  id: number;
  internal_job_id?: number | null;
  title: string;
  updated_at?: string;
  location?: { name?: string | null } | null;
  absolute_url: string;
  content?: string;
  departments?: { name?: string }[];
  offices?: { name?: string; location?: string | null }[];
}

export function mapGreenhouseJob(j: GreenhouseJob, token: string, company: string): NormalizedJob {
  const description = stripHtml(decodeHtmlEntities(j.content ?? '')).slice(0, 20000);
  const location = j.location?.name ?? null;
  const officeText = (j.offices ?? []).map((o) => o.location ?? o.name ?? '').join(' ');
  const posted = j.updated_at ? new Date(j.updated_at) : null;
  return {
    source: 'greenhouse', externalId: `${token}:${j.id}`, title: j.title, company, description, url: j.absolute_url,
    location, workMode: detectWorkMode(`${j.title} ${location ?? ''} ${officeText}`), level: detectLevel(j.title),
    contractType: null, postedAt: posted && !isNaN(posted.getTime()) ? posted : null,
    salaryMin: null, salaryMax: null, currency: null, techs: extractTechs(`${j.title}\n${description}`),
  };
}

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

export const greenhouseProvider: JobProvider = {
  name: 'greenhouse',
  isConfigured: () => true, // API pública: não precisa de chave, só dos identificadores das empresas
  skipReason: (p) => (p.greenhouseTokens?.length ? null : 'nenhum identificador de empresa (board token) configurado'),
  async search(p): Promise<SearchResult> {
    const tokens = p.greenhouseTokens ?? [];
    const settled = await mapSettled(tokens, 4, async (token) => {
      const base = `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(token)}`;
      const [list, board] = await Promise.all([
        fetchJson<{ jobs?: GreenhouseJob[] }>(`${base}/jobs?content=true`, 30000),
        fetchJson<{ name?: string }>(base).catch(() => ({} as { name?: string })), // nome é opcional
      ]);
      if (!Array.isArray(list.jobs)) throw new Error('resposta inesperada');
      const company = board.name?.trim() || prettifySlug(token);
      return list.jobs.filter((j) => j.internal_job_id !== null).map((j) => mapGreenhouseJob(j, token, company)); // null = "prospect post"
    });

    const jobs: NormalizedJob[] = [];
    const warnings: string[] = [];
    settled.forEach((r, i) => {
      if (r.status === 'fulfilled') jobs.push(...r.value);
      else warnings.push(`${tokens[i]}: ${errText(r.reason)}`);
    });
    if (!jobs.length && warnings.length === tokens.length) throw new Error(warnings.join('; ')); // todas falharam => erro da fonte
    return { jobs: jobs.filter((j) => matchesQuery(j, p.q) && matchesLocation(j, p.location)), warnings };
  },
};
