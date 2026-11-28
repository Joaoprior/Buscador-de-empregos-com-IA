export type WorkMode = 'remote' | 'hybrid' | 'onsite';
export type JobLevel = 'estagio' | 'junior' | 'pleno' | 'senior';

export interface NormalizedJob {
  source: string;
  externalId: string;
  title: string;
  company: string;
  description: string;
  url: string;
  location: string | null;
  workMode: WorkMode | null;
  level: JobLevel | null;
  contractType: string | null;
  postedAt: Date | null;
  salaryMin: number | null;
  salaryMax: number | null;
  currency: string | null;
  techs: string[];
}

export interface SearchParams {
  q?: string;
  location?: string;
}

export interface JobProvider {
  name: string;
  isConfigured(): boolean;
  search(params: SearchParams): Promise<NormalizedJob[]>;
}
