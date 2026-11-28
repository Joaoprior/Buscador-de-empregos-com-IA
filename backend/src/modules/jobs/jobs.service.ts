import { exec, query } from '../../config/db';
import { PROVIDERS } from '../../providers';
import { dedupeHash } from '../../providers/normalize';
import type { NormalizedJob } from '../../providers/types';
import { msg } from '../../utils/http';

const CACHE_TTL_MS = 30 * 60 * 1000; // evita martelar APIs públicas com limites de uso
const cache = new Map<string, { at: number; jobs: NormalizedJob[] }>();

export interface ProviderReport { name: string; status: 'ok' | 'error' | 'skipped'; found: number; inserted: number; error?: string }
export interface SearchReport { found: number; inserted: number; newJobIds: number[]; providers: ProviderReport[] }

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

export async function searchAndStore(p: { q?: string; location?: string; providers?: string[] }): Promise<SearchReport> {
  const selected = PROVIDERS.filter((x) => !p.providers?.length || p.providers.includes(x.name));
  const report: SearchReport = { found: 0, inserted: 0, newJobIds: [], providers: [] };

  const results = await Promise.allSettled(
    selected.map(async (prov) => {
      if (!prov.isConfigured()) return { prov, skipped: true as const, jobs: [] as NormalizedJob[] };
      const key = `${prov.name}|${p.q ?? ''}|${p.location ?? ''}`;
      const hit = cache.get(key);
      if (hit && Date.now() - hit.at < CACHE_TTL_MS) return { prov, skipped: false as const, jobs: hit.jobs };
      const jobs = await prov.search({ q: p.q, location: p.location });
      cache.set(key, { at: Date.now(), jobs });
      return { prov, skipped: false as const, jobs };
    })
  );

  for (const [i, r] of results.entries()) {
    const name = selected[i].name;
    if (r.status === 'rejected') {
      report.providers.push({ name, status: 'error', found: 0, inserted: 0, error: msg(r.reason) });
    } else if (r.value.skipped) {
      report.providers.push({ name, status: 'skipped', found: 0, inserted: 0, error: 'sem credenciais configuradas' });
    } else {
      const stored = await storeJobs(r.value.jobs);
      report.found += r.value.jobs.length;
      report.inserted += stored.inserted;
      report.newJobIds.push(...stored.newJobIds);
      report.providers.push({ name, status: 'ok', found: r.value.jobs.length, inserted: stored.inserted });
    }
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
