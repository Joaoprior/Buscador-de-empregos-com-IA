import { env } from '../config/env';
import { fetchJson } from './http';
import { detectLevel, detectWorkMode, extractTechs, stripHtml } from './normalize';
import type { JobProvider, NormalizedJob } from './types';

interface AdzunaJob {
  id: string; title: string; description?: string; created?: string; redirect_url: string;
  company?: { display_name?: string }; location?: { display_name?: string };
  salary_min?: number; salary_max?: number; contract_time?: string; contract_type?: string;
}

const CURRENCY: Record<string, string> = { br: 'BRL', us: 'USD', gb: 'GBP', ca: 'CAD', au: 'AUD', pt: 'EUR', de: 'EUR', fr: 'EUR', es: 'EUR' };

export const adzunaProvider: JobProvider = {
  name: 'adzuna',
  isConfigured: () => Boolean(env.ADZUNA_APP_ID && env.ADZUNA_APP_KEY),
  async search({ q, location }) {
    const qs = new URLSearchParams({
      app_id: env.ADZUNA_APP_ID!, app_key: env.ADZUNA_APP_KEY!, results_per_page: '50', 'content-type': 'application/json',
    });
    if (q) qs.set('what', q);
    if (location) qs.set('where', location);
    const data = await fetchJson<{ results?: AdzunaJob[] }>(
      `https://api.adzuna.com/v1/api/jobs/${env.ADZUNA_COUNTRY}/search/1?${qs}`
    );
    return (data.results ?? []).map((j): NormalizedJob => {
      const description = stripHtml(j.description ?? '').slice(0, 20000);
      const loc = j.location?.display_name ?? null;
      return {
        source: 'adzuna', externalId: String(j.id), title: j.title, company: j.company?.display_name ?? 'Empresa não informada',
        description, url: j.redirect_url, location: loc, workMode: detectWorkMode(`${j.title} ${description.slice(0, 600)} ${loc ?? ''}`),
        level: detectLevel(j.title), contractType: j.contract_time ?? j.contract_type ?? null,
        postedAt: j.created ? new Date(j.created) : null,
        salaryMin: j.salary_min ? Math.round(j.salary_min) : null, salaryMax: j.salary_max ? Math.round(j.salary_max) : null,
        currency: j.salary_min || j.salary_max ? CURRENCY[env.ADZUNA_COUNTRY] ?? null : null,
        techs: extractTechs(`${j.title}\n${description}`),
      };
    });
  },
};
