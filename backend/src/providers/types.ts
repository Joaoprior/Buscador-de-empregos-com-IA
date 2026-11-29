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
  /** ISO 3166-1 alpha-2 quando a fonte informa (ex.: Lever). Usado só nos filtros, não é gravado no banco. */
  country?: string | null;
}

export interface SearchParams {
  q?: string;
  location?: string;
  /** Máximo de vagas devolvidas por fonte (padrão 50). */
  limit?: number;
  /** Identificadores (board tokens) das empresas consultadas no Greenhouse. */
  greenhouseTokens?: string[];
  /** Identificadores (site slugs) das empresas consultadas no Lever. */
  leverSites?: string[];
}

export interface SearchResult {
  jobs: NormalizedJob[];
  /** Falhas parciais (ex.: uma empresa fora do ar) que não impedem as demais. */
  warnings?: string[];
}

export interface JobProvider {
  name: string;
  isConfigured(): boolean;
  /** Motivo pelo qual a fonte não pode rodar com estes parâmetros (ex.: nenhum identificador configurado). */
  skipReason?(params: SearchParams): string | null;
  search(params: SearchParams): Promise<NormalizedJob[] | SearchResult>;
}
