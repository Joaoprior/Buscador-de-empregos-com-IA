import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';
import { greenhouseProvider, mapGreenhouseJob } from './greenhouse';
import { leverProvider, mapLeverPosting } from './lever';
import type { SearchResult } from './types';

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

type Route = (url: string) => { status?: number; body?: unknown; raw?: string } | undefined;
function mockFetch(route: Route, calls: string[] = []) {
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = String(input);
    calls.push(url);
    const r = route(url) ?? { status: 404, body: {} };
    return new Response(r.raw ?? JSON.stringify(r.body ?? {}), { status: r.status ?? 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  return calls;
}
const run = async (p: typeof greenhouseProvider, params: Parameters<typeof greenhouseProvider.search>[0]) => (await p.search(params)) as SearchResult;

// ---------------- Greenhouse ----------------
const ghJob = (id: number, title: string, extra: Record<string, unknown> = {}) => ({
  id, internal_job_id: id + 1000, title, updated_at: '2026-11-20T10:00:00-03:00', location: { name: 'São Paulo, Brazil' },
  absolute_url: `https://boards.greenhouse.io/acme/jobs/${id}`, content: '&lt;p&gt;Requisitos: &lt;b&gt;React&lt;/b&gt; e TypeScript&lt;/p&gt;', ...extra,
});

test('greenhouse: mapeia vaga, decodifica HTML escapado e identifica a fonte/link original', () => {
  const j = mapGreenhouseJob(ghJob(7, 'Desenvolvedor Front-end Júnior') as never, 'acme', 'Acme Inc');
  assert.equal(j.source, 'greenhouse');
  assert.equal(j.externalId, 'acme:7');
  assert.equal(j.company, 'Acme Inc');
  assert.equal(j.url, 'https://boards.greenhouse.io/acme/jobs/7');
  assert.equal(j.level, 'junior');
  assert.ok(!j.description.includes('<') && !j.description.includes('&lt;'), j.description);
  assert.ok(j.techs.includes('React') && j.techs.includes('TypeScript'));
  assert.equal(j.postedAt?.toISOString(), '2026-11-20T13:00:00.000Z');
});

test('greenhouse: sem identificadores a fonte é ignorada com motivo claro', () => {
  assert.match(greenhouseProvider.skipReason!({}) ?? '', /identificador/);
  assert.equal(greenhouseProvider.skipReason!({ greenhouseTokens: ['acme'] }), null);
});

test('greenhouse: usa os endpoints documentados, filtra por cargo e ignora prospect posts', async () => {
  const calls = mockFetch((url) => {
    if (url === 'https://boards-api.greenhouse.io/v1/boards/acme') return { body: { name: 'Acme Inc' } };
    if (url === 'https://boards-api.greenhouse.io/v1/boards/acme/jobs?content=true')
      return { body: { jobs: [ghJob(1, 'Frontend Engineer'), ghJob(2, 'Account Executive'), ghJob(3, 'Frontend Engineer (prospect)', { internal_job_id: null })] } };
    return undefined;
  });
  const r = await run(greenhouseProvider, { q: 'Desenvolvedor Front-end Jr', greenhouseTokens: ['acme'] });
  assert.deepEqual(r.jobs.map((j) => j.externalId), ['acme:1']);
  assert.equal(r.jobs[0].company, 'Acme Inc');
  assert.deepEqual(calls.sort(), ['https://boards-api.greenhouse.io/v1/boards/acme', 'https://boards-api.greenhouse.io/v1/boards/acme/jobs?content=true']);
});

test('greenhouse: uma empresa com erro vira aviso e as outras continuam', async () => {
  mockFetch((url) => {
    if (url.includes('/boards/ok/jobs')) return { body: { jobs: [ghJob(1, 'Frontend Engineer')] } };
    if (url.endsWith('/boards/ok')) return { body: { name: 'Ok SA' } };
    return { status: 404, body: {} };
  });
  const r = await run(greenhouseProvider, { greenhouseTokens: ['ok', 'inexistente'] });
  assert.equal(r.jobs.length, 1);
  assert.equal(r.warnings?.length, 1);
  assert.match(r.warnings![0], /inexistente: HTTP 404/);
});

test('greenhouse: se todas as empresas falham, a fonte retorna erro', async () => {
  mockFetch(() => ({ status: 429, body: {} }));
  await assert.rejects(() => greenhouseProvider.search({ greenhouseTokens: ['a', 'b'] }), /HTTP 429/);
});

test('greenhouse: nome da empresa cai para o identificador se a consulta do board falhar', async () => {
  mockFetch((url) => (url.includes('/jobs') ? { body: { jobs: [ghJob(1, 'Frontend Engineer')] } } : { status: 500 }));
  const r = await run(greenhouseProvider, { greenhouseTokens: ['acme-corp'] });
  assert.equal(r.jobs[0].company, 'Acme Corp');
});

// ---------------- Lever ----------------
const lvJob = (id: string, text: string, extra: Record<string, unknown> = {}) => ({
  id, text, categories: { location: 'São Paulo', commitment: 'Full-time', team: 'Eng' }, country: 'BR', workplaceType: 'hybrid',
  descriptionPlain: 'Sobre a vaga', lists: [{ text: 'Requisitos', content: '<li>React</li><li>Node.js</li>' }],
  hostedUrl: `https://jobs.lever.co/acme/${id}`, applyUrl: `https://jobs.lever.co/acme/${id}/apply`, ...extra,
});

test('lever: mapeia vaga com requisitos (lists), país, modalidade e link original', () => {
  const j = mapLeverPosting(lvJob('abc', 'Software Engineer Jr') as never, 'acme-corp');
  assert.equal(j.source, 'lever');
  assert.equal(j.externalId, 'acme-corp:abc');
  assert.equal(j.company, 'Acme Corp');
  assert.equal(j.url, 'https://jobs.lever.co/acme/abc');
  assert.equal(j.country, 'BR');
  assert.equal(j.workMode, 'hybrid');
  assert.equal(j.level, 'junior');
  assert.equal(j.contractType, 'Full-time');
  assert.ok(j.description.includes('Requisitos') && j.techs.includes('React') && j.techs.includes('Node.js'));
});

test('lever: workplaceType remote/on-site e sem identificadores', () => {
  assert.equal(mapLeverPosting(lvJob('1', 'Dev', { workplaceType: 'remote' }) as never, 's').workMode, 'remote');
  assert.equal(mapLeverPosting(lvJob('1', 'Dev', { workplaceType: 'on-site' }) as never, 's').workMode, 'onsite');
  assert.match(leverProvider.skipReason!({}) ?? '', /identificador/);
});

test('lever: pagina com skip/limit até a última página', async () => {
  const page1 = Array.from({ length: 100 }, (_, i) => lvJob(`p1-${i}`, 'Software Engineer'));
  const page2 = [lvJob('p2-0', 'Software Engineer')];
  const calls = mockFetch((url) => (url.includes('skip=0') ? { body: page1 } : url.includes('skip=100') ? { body: page2 } : { body: [] }));
  const r = await run(leverProvider, { leverSites: ['acme'] });
  assert.equal(r.jobs.length, 101);
  assert.equal(calls.length, 2);
  assert.ok(calls[0].startsWith('https://api.lever.co/v0/postings/acme?mode=json&skip=0&limit=100'));
});

test('lever: 404 na instância global tenta a instância EU', async () => {
  const calls = mockFetch((url) => (url.startsWith('https://api.eu.lever.co/') ? { body: [lvJob('eu1', 'Software Engineer')] } : { status: 404 }));
  const r = await run(leverProvider, { leverSites: ['europa'] });
  assert.equal(r.jobs.length, 1);
  assert.ok(calls.some((c) => c.startsWith('https://api.lever.co/')) && calls.some((c) => c.startsWith('https://api.eu.lever.co/')));
});

test('lever: resposta que não é lista (HTML) vira erro claro; falha parcial vira aviso', async () => {
  mockFetch((url) => (url.includes('/postings/bom') ? { body: [lvJob('1', 'Software Engineer')] } : { raw: '{"nao":"lista"}' }));
  const r = await run(leverProvider, { leverSites: ['bom', 'ruim'] });
  assert.equal(r.jobs.length, 1);
  assert.match(r.warnings![0], /ruim: resposta inesperada/);
  await assert.rejects(() => leverProvider.search({ leverSites: ['ruim'] }), /resposta inesperada/);
});
