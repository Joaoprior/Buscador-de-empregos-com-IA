import { adzunaProvider } from './adzuna';
import { greenhouseProvider } from './greenhouse';
import { leverProvider } from './lever';
import { remotiveProvider } from './remotive';
import type { JobProvider } from './types';

// Somente fontes com integração real e funcional. Arbeitnow foi descontinuada (foco em vagas da Europa).
export const PROVIDERS: JobProvider[] = [adzunaProvider, remotiveProvider, greenhouseProvider, leverProvider];
export const PROVIDER_NAMES = PROVIDERS.map((p) => p.name) as [string, ...string[]];

/** Fontes que dependem de identificadores de empresas configurados pelo usuário (sem chave de API). */
export const IDENTIFIER_PROVIDERS = ['greenhouse', 'lever'] as const;

export const PROVIDER_LABELS: Record<string, string> = { adzuna: 'Adzuna', remotive: 'Remotive', greenhouse: 'Greenhouse', lever: 'Lever' };
/** Padrão para quem ainda não configurou: fontes que funcionam sem identificadores de empresas. */
export const DEFAULT_SOURCES = ['adzuna', 'remotive'];
