// Orquestração das buscas em várias fontes. Sem dependência de banco/env (testável isoladamente).
import { isBrazilianJob, matchesLevels } from './filters';
import { dedupeHash } from './normalize';
import type { JobLevel, JobProvider, NormalizedJob, SearchParams, SearchResult } from './types';

export interface SearchOptions extends SearchParams {
  levels?: JobLevel[];
  brazilOnly?: boolean;
  adzunaCountry?: string;
}

export interface ProviderOutcome {
  name: string;
  status: 'ok' | 'error' | 'skipped';
  jobs: NormalizedJob[];
  warnings: string[];
  error?: string;
}

type CacheMap = Map<string, { at: number; result: SearchResult }>;
export interface RunDeps { cache?: CacheMap; ttlMs?: number; now?: () => number; log?: (line: string) => void }

export const DEFAULT_LIMIT = 50;

const msgOf = (e: unknown) => (e instanceof Error ? e.message : String(e));
const time = (j: NormalizedJob) => (j.postedAt ? j.postedAt.getTime() : 0);

/** Filtros pós-busca: nível, Brasil, ordenação por data e limite máximo de resultados. */
export function applyFilters(jobs: NormalizedJob[], opts: SearchOptions): NormalizedJob[] {
  const levels = opts.levels ?? [];
  return jobs
    .filter((j) => matchesLevels(j, levels))
    .filter((j) => !opts.brazilOnly || isBrazilianJob(j, { adzunaCountry: opts.adzunaCountry }))
    .sort((a, b) => time(b) - time(a))
    .slice(0, Math.max(1, opts.limit ?? DEFAULT_LIMIT));
}

// Fontes diretas (página de carreira da própria empresa) têm preferência sobre agregadores quando a mesma vaga aparece nas duas.
const PRIORITY: Record<string, number> = { greenhouse: 0, lever: 0 };

/** Remove vagas repetidas entre fontes (mesmo cargo + mesma empresa), mantendo a fonte direta quando houver. */
export function dedupeJobs(jobs: NormalizedJob[]): NormalizedJob[] {
  const ordered = [...jobs].sort((a, b) => (PRIORITY[a.source] ?? 1) - (PRIORITY[b.source] ?? 1));
  const seen = new Set<string>();
  const out: NormalizedJob[] = [];
  for (const j of ordered) {
    const key = dedupeHash(j.title, j.company);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(j);
  }
  return out;
}

function cacheKey(p: JobProvider, o: SearchOptions): string {
  return JSON.stringify([p.name, o.q ?? '', o.location ?? '', p.name === 'greenhouse' ? o.greenhouseTokens : null, p.name === 'lever' ? o.leverSites : null]);
}

/** Roda as fontes em paralelo. Falha de uma fonte nunca derruba as outras. */
export async function runProviders(selected: JobProvider[], opts: SearchOptions, deps: RunDeps = {}): Promise<ProviderOutcome[]> {
  const { cache, ttlMs = 0, now = Date.now, log = (l) => console.warn(l) } = deps;
  return Promise.all(
    selected.map(async (prov): Promise<ProviderOutcome> => {
      if (!prov.isConfigured()) return { name: prov.name, status: 'skipped', jobs: [], warnings: [], error: 'sem credenciais configuradas' };
      const reason = prov.skipReason?.(opts);
      if (reason) return { name: prov.name, status: 'skipped', jobs: [], warnings: [], error: reason };
      try {
        const key = cacheKey(prov, opts);
        const hit = cache?.get(key);
        let res: SearchResult;
        if (hit && now() - hit.at < ttlMs) {
          res = hit.result;
        } else {
          const raw = await prov.search(opts);
          res = Array.isArray(raw) ? { jobs: raw } : raw;
          cache?.set(key, { at: now(), result: res });
        }
        const warnings = res.warnings ?? [];
        warnings.forEach((w) => log(`[jobs:${prov.name}] aviso: ${w}`));
        return { name: prov.name, status: 'ok', jobs: applyFilters(res.jobs, opts), warnings };
      } catch (e) {
        log(`[jobs:${prov.name}] erro: ${msgOf(e)}`);
        return { name: prov.name, status: 'error', jobs: [], warnings: [], error: msgOf(e) };
      }
    })
  );
}
