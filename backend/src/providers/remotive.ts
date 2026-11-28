import { fetchJson } from './http';
import { detectLevel, extractTechs, stripHtml } from './normalize';
import type { JobProvider, NormalizedJob } from './types';

interface RemotiveJob {
  id: number; url: string; title: string; company_name: string; tags?: string[];
  job_type?: string; publication_date?: string; candidate_required_location?: string; description?: string;
}

export const remotiveProvider: JobProvider = {
  name: 'remotive',
  isConfigured: () => true, // API pública, sem chave
  async search({ q }) {
    const qs = new URLSearchParams({ limit: '50' });
    if (q) qs.set('search', q);
    const data = await fetchJson<{ jobs?: RemotiveJob[] }>(`https://remotive.com/api/remote-jobs?${qs}`);
    return (data.jobs ?? []).map((j): NormalizedJob => {
      const description = stripHtml(j.description ?? '').slice(0, 20000);
      return {
        source: 'remotive', externalId: String(j.id), title: j.title, company: j.company_name, description,
        url: j.url, location: j.candidate_required_location ?? null, workMode: 'remote',
        level: detectLevel(j.title), contractType: j.job_type ?? null,
        postedAt: j.publication_date ? new Date(j.publication_date) : null,
        salaryMin: null, salaryMax: null, currency: null,
        techs: extractTechs(`${j.title}\n${description}`, j.tags ?? []),
      };
    });
  },
};
