import { fetchJson } from './http';
import { detectLevel, detectWorkMode, extractTechs, stripHtml } from './normalize';
import type { JobProvider, NormalizedJob } from './types';

interface ArbeitnowJob {
  slug: string; company_name: string; title: string; description: string; remote: boolean;
  url: string; tags?: string[]; job_types?: string[]; location?: string; created_at?: number;
}

export const arbeitnowProvider: JobProvider = {
  name: 'arbeitnow',
  isConfigured: () => true, // API pública, sem chave; sem parâmetro de busca -> filtramos localmente
  async search({ q }) {
    const data = await fetchJson<{ data?: ArbeitnowJob[] }>('https://www.arbeitnow.com/api/job-board-api');
    const term = q?.toLowerCase().trim();
    return (data.data ?? [])
      .filter((j) => !term || `${j.title} ${j.company_name} ${(j.tags ?? []).join(' ')}`.toLowerCase().includes(term))
      .map((j): NormalizedJob => {
        const description = stripHtml(j.description ?? '').slice(0, 20000);
        return {
          source: 'arbeitnow', externalId: j.slug, title: j.title, company: j.company_name, description, url: j.url,
          location: j.location ?? null, workMode: detectWorkMode(`${j.title} ${j.location ?? ''}`, j.remote),
          level: detectLevel(j.title), contractType: j.job_types?.[0] ?? null,
          postedAt: j.created_at ? new Date(j.created_at * 1000) : null,
          salaryMin: null, salaryMax: null, currency: null,
          techs: extractTechs(`${j.title}\n${description}`, j.tags ?? []),
        };
      });
  },
};
