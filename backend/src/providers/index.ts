import { adzunaProvider } from './adzuna';
import { arbeitnowProvider } from './arbeitnow';
import { remotiveProvider } from './remotive';
import type { JobProvider } from './types';

export const PROVIDERS: JobProvider[] = [adzunaProvider, remotiveProvider, arbeitnowProvider];
export const PROVIDER_NAMES = PROVIDERS.map((p) => p.name) as [string, ...string[]];
