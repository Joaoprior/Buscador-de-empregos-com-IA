import assert from 'node:assert/strict';
import test from 'node:test';

// env.ts valida variáveis na importação; definimos valores de teste antes de importar o módulo.
process.env.JWT_SECRET ??= 'segredo-de-teste-com-16+';
process.env.SERVICE_TOKEN ??= 'service-token-de-teste-16+';

test('configurações de fontes: padrão, validação de identificadores e fonte descontinuada', async () => {
  const { settingsSchema } = await import('../modules/automation/automation.service');
  const { PROVIDER_NAMES } = await import('./index');

  assert.deepEqual([...PROVIDER_NAMES], ['adzuna', 'greenhouse', 'lever']);
  assert.ok(!PROVIDER_NAMES.includes('arbeitnow') && !PROVIDER_NAMES.includes('remotive'));

  const def = settingsSchema.parse({});
  assert.deepEqual(def.sources, ['adzuna']);
  assert.deepEqual([def.greenhouseTokens, def.leverSites, def.levels, def.brazilOnly], [[], [], [], false]);

  const ok = settingsSchema.parse({
    sources: ['greenhouse', 'lever'],
    greenhouseTokens: ['https://boards.greenhouse.io/Stripe', 'stripe', ' nubank '],
    leverSites: ['https://jobs.lever.co/palantir'], levels: ['estagio', 'junior'], brazilOnly: true,
  });
  assert.deepEqual(ok.greenhouseTokens, ['stripe', 'nubank']);
  assert.deepEqual(ok.leverSites, ['palantir']);
  assert.deepEqual(ok.sources, ['greenhouse', 'lever']);

  assert.throws(() => settingsSchema.parse({ sources: ['arbeitnow'] }));
  assert.throws(() => settingsSchema.parse({ sources: ['remotive'] }));
  assert.throws(() => settingsSchema.parse({ sources: ['gupy'] }));
  assert.throws(() => settingsSchema.parse({ greenhouseTokens: ['com espaço'] }));
  assert.throws(() => settingsSchema.parse({ leverSites: ['../x'] }));
  assert.throws(() => settingsSchema.parse({ levels: ['diretor'] }));
});
