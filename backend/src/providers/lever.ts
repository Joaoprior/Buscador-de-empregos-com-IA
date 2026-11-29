// Lever Postings API (pública, leitura sem autenticação):
//   GET https://api.lever.co/v0/postings/{site}?mode=json&skip=N&limit=100      (instância global)
//   GET https://api.eu.lever.co/v0/postings/{site}?mode=json&skip=N&limit=100   (instância EU, usada se a global responder 404)
// Docs: https://github.com/lever/postings-api — não há busca por texto, então filtramos aqui.
import { fetchJson, mapSettled } from './http';
import { matchesLocation, matchesQuery } from './filters';
import { detectLevel, detectWorkMode, extractTechs, stripHtml } from './normalize';
import { prettifySlug } from './slugs';
import type { JobProvider, NormalizedJob, SearchResult, WorkMode } from './types';

export interface LeverPosting {
  id: string;
  text: string;
  categories?: { location?: string | null; commitment?: string | null; team?: string | null; department?: string | null; allLocations?: string[] };
  country?: string | null;
  descriptionPlain?: string;
  description?: string;
  additionalPlain?: string;
  lists?: { text?: string; content?: string }[];
  hostedUrl?: string;
  applyUrl?: string;
  workplaceType?: string;
  createdAt?: number; // não consta na lista documentada; usado apenas se vier como número
}

const PAGE = 100;
const MAX_PAGES = 5;
const WORKPLACE: Record<string, WorkMode> = { remote: 'remote', hybrid: 'hybrid', 'on-site': 'onsite' };

export function mapLeverPosting(j: LeverPosting, site: string): NormalizedJob {
  const body = j.descriptionPlain ?? stripHtml(j.description ?? '');
  const lists = (j.lists ?? []).map((l) => `${l.text ?? ''}\n${stripHtml(l.content ?? '')}`).join('\n\n'); // requisitos/benefícios ficam aqui
  const description = [body, lists, j.additionalPlain ?? ''].filter(Boolean).join('\n\n').slice(0, 20000);
  const location = j.categories?.location ?? j.categories?.allLocations?.join(' / ') ?? null;
  const created = typeof j.createdAt === 'number' ? new Date(j.createdAt) : null;
  return {
    source: 'lever', externalId: `${site}:${j.id}`, title: j.text, company: prettifySlug(site), description,
    url: j.hostedUrl ?? j.applyUrl ?? '', location, country: j.country ?? null,
    workMode: WORKPLACE[j.workplaceType ?? ''] ?? detectWorkMode(`${j.text} ${location ?? ''}`),
    level: detectLevel(j.text), contractType: j.categories?.commitment ?? null,
    postedAt: created && !isNaN(created.getTime()) ? created : null,
    salaryMin: null, salaryMax: null, currency: null, // salaryRange tem intervalos variados (hora/mês/ano); não gravamos para não misturar unidades
    techs: extractTechs(`${j.text}\n${description}`),
  };
}

async function fetchSite(host: string, site: string): Promise<LeverPosting[]> {
  const all: LeverPosting[] = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const url = `https://${host}/v0/postings/${encodeURIComponent(site)}?mode=json&skip=${page * PAGE}&limit=${PAGE}`;
    const data = await fetchJson<LeverPosting[]>(url, 30000);
    if (!Array.isArray(data)) throw new Error('resposta inesperada (não é JSON de vagas)'); // a API às vezes devolve HTML
    all.push(...data);
    if (data.length < PAGE) break;
  }
  return all;
}

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

export const leverProvider: JobProvider = {
  name: 'lever',
  isConfigured: () => true,
  skipReason: (p) => (p.leverSites?.length ? null : 'nenhum identificador de empresa (site) configurado'),
  async search(p): Promise<SearchResult> {
    const sites = p.leverSites ?? [];
    const settled = await mapSettled(sites, 4, async (site) => {
      let postings: LeverPosting[];
      try {
        postings = await fetchSite('api.lever.co', site);
      } catch (e) {
        if (errText(e) !== 'HTTP 404') throw e;
        postings = await fetchSite('api.eu.lever.co', site); // empresa hospedada na instância EU
      }
      return postings.filter((x) => x.id && x.text).map((x) => mapLeverPosting(x, site)).filter((j) => j.url);
    });

    const jobs: NormalizedJob[] = [];
    const warnings: string[] = [];
    settled.forEach((r, i) => {
      if (r.status === 'fulfilled') jobs.push(...r.value);
      else warnings.push(`${sites[i]}: ${errText(r.reason)}`);
    });
    if (!jobs.length && warnings.length === sites.length) throw new Error(warnings.join('; '));
    return { jobs: jobs.filter((j) => matchesQuery(j, p.q) && matchesLocation(j, p.location)), warnings };
  },
};
