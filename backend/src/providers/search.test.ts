import assert from 'node:assert/strict';
import test from 'node:test';
import { applyFilters, dedupeJobs, runProviders } from './search';
import type { JobProvider, NormalizedJob } from './types';

const job = (source: string, title: string, extra: Partial<NormalizedJob> = {}): NormalizedJob => ({
  source, externalId: `${source}-${title}`, title, company: 'Acme', description: '', url: `https://x/${source}/${title}`, location: 'São Paulo, Brazil',
  workMode: null, level: null, contractType: null, postedAt: null, salaryMin: null, salaryMax: null, currency: null, techs: [], ...extra,
});
const fake = (name: string, fn: () => Promise<NormalizedJob[]> | NormalizedJob[], extra: Partial<JobProvider> = {}): JobProvider => ({
  name, isConfigured: () => true, search: async () => fn(), ...extra,
});
const quiet = { log: () => {} };

test('falha em uma fonte não interrompe as demais', async () => {
  const out = await runProviders([
    fake('adzuna', () => { throw new Error('HTTP 500'); }),
    fake('remotive', () => [job('remotive', 'Dev')]),
    fake('lever', () => ({ jobs: [job('lever', 'Dev 2')], warnings: ['x: HTTP 404'] }) as never),
  ], {}, quiet);
  assert.deepEqual(out.map((o) => o.status), ['error', 'ok', 'ok']);
  assert.equal(out[0].error, 'HTTP 500');
  assert.equal(out[1].jobs.length, 1);
  assert.deepEqual(out[2].warnings, ['x: HTTP 404']);
});

test('erros e avisos são registrados em log com o nome da fonte', async () => {
  const lines: string[] = [];
  await runProviders([fake('greenhouse', () => { throw new Error('HTTP 429'); }), fake('lever', () => ({ jobs: [], warnings: ['acme: HTTP 404'] }) as never)], {}, { log: (l) => lines.push(l) });
  assert.deepEqual(lines, ['[jobs:greenhouse] erro: HTTP 429', '[jobs:lever] aviso: acme: HTTP 404']);
});

test('fonte sem credenciais ou sem identificadores é ignorada com motivo', async () => {
  const out = await runProviders([
    fake('adzuna', () => [], { isConfigured: () => false }),
    fake('greenhouse', () => [], { skipReason: () => 'nenhum identificador' }),
  ], {}, quiet);
  assert.deepEqual(out.map((o) => [o.status, o.error]), [['skipped', 'sem credenciais configuradas'], ['skipped', 'nenhum identificador']]);
});

test('filtro júnior remove sênior/pleno/gerência nos resultados de todas as fontes', async () => {
  const jobs = [job('adzuna', 'Desenvolvedor Júnior', { level: 'junior' }), job('adzuna', 'Desenvolvedor Sênior', { level: 'senior' }),
    job('adzuna', 'Gerente de TI'), job('adzuna', 'Analista de Sistemas')];
  const [o] = await runProviders([fake('adzuna', () => jobs)], { levels: ['estagio', 'junior'] }, quiet);
  assert.deepEqual(o.jobs.map((j) => j.title).sort(), ['Analista de Sistemas', 'Desenvolvedor Júnior']);
});

test('restrição ao Brasil exclui vagas de outros países', async () => {
  const jobs = [job('greenhouse', 'A', { location: 'São Paulo, Brazil' }), job('greenhouse', 'B', { location: 'Berlin, Germany' }),
    job('lever', 'C', { location: 'Remote', country: 'US', workMode: 'remote' }), job('lever', 'D', { location: 'Remote', country: 'BR', workMode: 'remote' }),
    job('remotive', 'E', { location: 'USA Only', workMode: 'remote' }), job('remotive', 'F', { location: 'Worldwide', workMode: 'remote' }),
    job('adzuna', 'G', { location: 'Curitiba' })];
  const [o] = await runProviders([fake('mix', () => jobs)], { brazilOnly: true, adzunaCountry: 'br' }, quiet);
  assert.deepEqual(o.jobs.map((j) => j.title).sort(), ['A', 'D', 'F', 'G']);
  const [semFiltro] = await runProviders([fake('mix', () => jobs)], { brazilOnly: false }, quiet);
  assert.equal(semFiltro.jobs.length, 7);
});

test('limite máximo de resultados e ordenação pela data mais recente', () => {
  const jobs = [1, 2, 3, 4].map((d) => job('x', `V${d}`, { postedAt: new Date(`2026-11-0${d}T00:00:00Z`) }));
  assert.deepEqual(applyFilters(jobs, { limit: 2 }).map((j) => j.title), ['V4', 'V3']);
});

test('duplicadas entre fontes são removidas, preferindo a página de carreira da empresa', () => {
  const out = dedupeJobs([
    job('adzuna', 'Desenvolvedor Front-end', { company: 'Ação S.A.' }),
    job('lever', 'desenvolvedor front end', { company: 'acao s a' }),
    job('remotive', 'Outra vaga'),
  ]);
  assert.equal(out.length, 2);
  assert.equal(out.find((j) => j.title.toLowerCase().includes('front'))!.source, 'lever');
});

test('cache evita nova chamada à fonte dentro do TTL e respeita mudança de parâmetros', async () => {
  let calls = 0;
  const p = fake('remotive', () => { calls++; return [job('remotive', 'Dev')]; });
  const cache = new Map();
  let t = 0;
  const deps = { cache, ttlMs: 1000, now: () => t, log: () => {} };
  await runProviders([p], { q: 'react' }, deps);
  await runProviders([p], { q: 'react' }, deps);
  assert.equal(calls, 1);
  await runProviders([p], { q: 'vue' }, deps);
  assert.equal(calls, 2);
  t = 5000;
  await runProviders([p], { q: 'react' }, deps);
  assert.equal(calls, 3);
});

test('mudar só o filtro de nível reaproveita o cache (filtros são aplicados depois)', async () => {
  let calls = 0;
  const p = fake('adzuna', () => { calls++; return [job('adzuna', 'Dev Sênior', { level: 'senior' }), job('adzuna', 'Dev Jr', { level: 'junior' })]; });
  const deps = { cache: new Map(), ttlMs: 1000, now: () => 0, log: () => {} };
  const a = await runProviders([p], { levels: ['junior'] }, deps);
  const b = await runProviders([p], {}, deps);
  assert.equal(calls, 1);
  assert.equal(a[0].jobs.length, 1);
  assert.equal(b[0].jobs.length, 2);
});
