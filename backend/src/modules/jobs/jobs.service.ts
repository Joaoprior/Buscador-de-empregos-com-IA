import { exec, query } from '../../config/db';
import { env } from '../../config/env';
import { PROVIDERS } from '../../providers';
import { dedupeHash } from '../../providers/normalize';
import { dedupeJobs, runProviders, type SearchOptions } from '../../providers/search';
import type { NormalizedJob, SearchResult } from '../../providers/types';

const CACHE_TTL_MS = 30 * 60 * 1000; // evita martelar APIs públicas com limites de uso
const cache = new Map<string, { at: number; result: SearchResult }>();

export interface ProviderReport { name: string; status: 'ok' | 'error' | 'skipped'; found: number; inserted: number; error?: string; warnings?: string[] }
export interface SearchReport { found: number; inserted: number; duplicates: number; newJobIds: number[]; providers: ProviderReport[] }

export async function storeJobs(jobs: NormalizedJob[]): Promise<{ inserted: number; newJobIds: number[] }> {
  const newJobIds: number[] = [];
  for (const j of jobs) {
    if (!j.url || j.url.length > 1000 || !j.title || !j.externalId) continue;
    const res = await exec(
      `INSERT IGNORE INTO jobs (source, external_id, dedupe_hash, title, company, description, url, location, work_mode, level,
         contract_type, posted_at, salary_min, salary_max, currency, techs)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [j.source, j.externalId.slice(0, 190), dedupeHash(j.title, j.company), j.title.slice(0, 300), j.company.slice(0, 200),
       j.description, j.url, j.location?.slice(0, 255) ?? null, j.workMode, j.level, j.contractType?.slice(0, 60) ?? null,
       j.postedAt && !isNaN(j.postedAt.getTime()) ? j.postedAt : null, j.salaryMin, j.salaryMax, j.currency, JSON.stringify(j.techs)]
    );
    if (res.affectedRows === 1) newJobIds.push(res.insertId); // 0 => duplicada (mesmo id externo ou mesmo cargo+empresa)
  }
  return { inserted: newJobIds.length, newJobIds };
}

export interface SearchInput extends Omit<SearchOptions, 'adzunaCountry'> { providers?: string[] }

/**
 * Busca nas fontes selecionadas (uma falha não interrompe as outras), aplica filtros (nível, Brasil, limite),
 * remove duplicadas entre fontes e grava as novas vagas.
 */
export async function searchAndStore(p: SearchInput): Promise<SearchReport> {
  const selected = PROVIDERS.filter((x) => p.providers === undefined || p.providers.includes(x.name)); // lista vazia = nenhuma fonte ativada
  const { providers: _ignored, ...opts } = p;
  const outcomes = await runProviders(selected, { ...opts, adzunaCountry: env.ADZUNA_COUNTRY }, { cache, ttlMs: CACHE_TTL_MS });

  const all = outcomes.flatMap((o) => o.jobs);
  const unique = dedupeJobs(all);
  const report: SearchReport = { found: 0, inserted: 0, duplicates: all.length - unique.length, newJobIds: [], providers: [] };

  for (const o of outcomes) {
    if (o.status !== 'ok') {
      report.providers.push({ name: o.name, status: o.status, found: 0, inserted: 0, error: o.error });
      continue;
    }
    const stored = await storeJobs(unique.filter((j) => j.source === o.name));
    report.found += o.jobs.length;
    report.inserted += stored.inserted;
    report.newJobIds.push(...stored.newJobIds);
    report.providers.push({ name: o.name, status: 'ok', found: o.jobs.length, inserted: stored.inserted, ...(o.warnings.length ? { warnings: o.warnings } : {}) });
  }
  return report;
}

export async function getJobRow(jobId: number) {
  const [j] = await query('SELECT * FROM jobs WHERE id=?', [jobId]);
  return j as
    | { id: number; title: string; company: string; location: string | null; description: string | null; techs: string[] | null; [k: string]: any }
    | undefined;
}

export function jobDto(r: any) {
  return {
    id: r.id, source: r.source, title: r.title, company: r.company, location: r.location, workMode: r.work_mode,
    level: r.level, contractType: r.contract_type, postedAt: r.posted_at, url: r.url,
    salaryMin: r.salary_min, salaryMax: r.salary_max, currency: r.currency, techs: r.techs ?? [],
    firstSeenAt: r.first_seen_at,
    ...(r.summary !== undefined ? { summary: r.summary } : {}),
    ...(r.description !== undefined ? { description: r.description } : {}),
    matchScore: r.match_score ?? null, matchLevel: r.match_level ?? null,
    saved: Boolean(r.saved), isNew: Boolean(r.is_new),
  };
}
