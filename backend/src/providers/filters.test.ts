import assert from 'node:assert/strict';
import test from 'node:test';
import { isBrazilianJob, isSeniorTitle, matchesLevels, matchesLocation, matchesQuery } from './filters';
import { detectLevel } from './normalize';
import { isValidSlug, normalizeSlug, prettifySlug } from './slugs';

const job = (title: string, extra: Record<string, unknown> = {}) => ({ title, level: detectLevel(title), techs: [] as string[], ...extra });

test('filtro júnior exclui sênior, pleno, especialista, coordenador, gerente e liderança', () => {
  const juniorOnly = ['estagio', 'junior'] as const;
  for (const t of ['Desenvolvedor Sênior', 'Senior Engineer', 'Desenvolvedor Pleno', 'Especialista em Dados', 'Coordenador de TI', 'Gerente de Engenharia', 'Tech Lead', 'Head of Engineering', 'Engineering Manager', 'Software Engineer III']) {
    assert.equal(matchesLevels(job(t), [...juniorOnly]), false, t);
  }
});

test('filtro júnior mantém júnior, estágio, trainee e títulos sem nível explícito', () => {
  const lv = ['estagio', 'junior'] as const;
  for (const t of ['Desenvolvedor Front-end Júnior', 'Estágio em Desenvolvimento', 'Programa Trainee TI', 'Analista de Sistemas Jr', 'Suporte Técnico', 'Desenvolvedor Full Stack']) {
    assert.equal(matchesLevels(job(t), [...lv]), true, t);
  }
  assert.equal(matchesLevels(job('Desenvolvedor Sênior'), []), true, 'sem filtro de nível nada é removido');
});

test('PL/SQL não é confundido com nível pleno', () => {
  assert.equal(isSeniorTitle('Desenvolvedor PL/SQL'), false);
  assert.equal(isSeniorTitle('Desenvolvedor Pl'), true);
});

test('Brasil: aceita BR, rejeita outros países', () => {
  const j = (location: string | null, extra: Record<string, unknown> = {}) => ({ source: 'greenhouse', location, country: null, workMode: null as null | 'remote', ...extra });
  assert.equal(isBrazilianJob(j('São Paulo, Brazil')), true);
  assert.equal(isBrazilianJob(j('Remote - Brasil')), true);
  assert.equal(isBrazilianJob(j('Curitiba')), true);
  assert.equal(isBrazilianJob(j('Campinas - SP')), true);
  assert.equal(isBrazilianJob(j('London, United Kingdom')), false);
  assert.equal(isBrazilianJob(j('New York, NY')), false);
  assert.equal(isBrazilianJob(j(null)), false);
  assert.equal(isBrazilianJob(j('Remote - USA', { workMode: 'remote' })), false);
  assert.equal(isBrazilianJob(j('Worldwide', { workMode: 'remote' })), true);
  assert.equal(isBrazilianJob(j('Remote LATAM', { workMode: 'remote' })), true);
  assert.equal(isBrazilianJob(j('Berlin', { country: 'DE' })), false);
  assert.equal(isBrazilianJob(j('Remote', { country: 'br' })), true);
  assert.equal(isBrazilianJob(j('Lisboa', { source: 'adzuna' }), { adzunaCountry: 'br' }), true);
  assert.equal(isBrazilianJob(j('Lisboa', { source: 'adzuna' }), { adzunaCountry: 'pt' }), false);
});

test('busca por texto: termos de cargo em português casam títulos em inglês e ignoram palavras de nível', () => {
  assert.equal(matchesQuery({ title: 'Frontend Engineer', techs: [] }, 'Desenvolvedor Front-end Jr'), true);
  assert.equal(matchesQuery({ title: 'Back-end Developer', techs: [] }, 'Desenvolvedor Backend'), true);
  assert.equal(matchesQuery({ title: 'Full Stack Software Engineer', techs: [] }, 'Desenvolvedor Full Stack Júnior'), true);
  assert.equal(matchesQuery({ title: 'Product Designer', techs: [] }, 'Desenvolvedor Front-end'), false);
  assert.equal(matchesQuery({ title: 'Account Executive', techs: ['React'] }, 'React'), true);
  assert.equal(matchesQuery({ title: 'Anything', techs: [] }, ''), true);
  assert.equal(matchesQuery({ title: 'Anything', techs: [] }, 'Júnior'), true, 'só palavra de nível => não restringe');
});

test('localização: remoto sempre passa; presencial precisa conter a cidade', () => {
  assert.equal(matchesLocation({ location: 'São Paulo, Brazil', workMode: null }, 'sao paulo'), true);
  assert.equal(matchesLocation({ location: 'Berlin', workMode: null }, 'São Paulo'), false);
  assert.equal(matchesLocation({ location: 'Berlin', workMode: 'remote' }, 'São Paulo'), true);
  assert.equal(matchesLocation({ location: null, workMode: null }, undefined), true);
});

test('identificadores: normaliza URLs de carreira e valida o formato', () => {
  assert.equal(normalizeSlug('stripe'), 'stripe');
  assert.equal(normalizeSlug('https://boards.greenhouse.io/stripe'), 'stripe');
  assert.equal(normalizeSlug('https://job-boards.greenhouse.io/stripe/jobs/123'), 'stripe');
  assert.equal(normalizeSlug('https://boards.greenhouse.io/embed/job_board?for=acme'), 'acme');
  assert.equal(normalizeSlug('https://jobs.lever.co/palantir'), 'palantir');
  assert.equal(normalizeSlug('https://jobs.eu.lever.co/leverdemo/abc/apply'), 'leverdemo');
  assert.equal(isValidSlug('acme-corp_2'), true);
  assert.equal(isValidSlug('../etc/passwd'), false);
  assert.equal(isValidSlug('com espaço'), false);
  assert.equal(isValidSlug(''), false);
  assert.equal(prettifySlug('acme-corp'), 'Acme Corp');
});
