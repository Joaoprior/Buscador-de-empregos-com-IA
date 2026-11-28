import assert from 'node:assert/strict';
import test from 'node:test';
import { dedupeHash, detectLevel, detectWorkMode, extractTechs, stripHtml } from './normalize';

test('extractTechs reconhece tecnologias sem falso positivo em JavaScript/MySQL', () => {
  const t = extractTechs('Vaga React com TypeScript, MySQL e JavaScript. Node.js é diferencial.');
  assert.ok(['React', 'TypeScript', 'MySQL', 'JavaScript', 'Node.js'].every((x) => t.includes(x)));
  assert.ok(!t.includes('Java'));
  assert.ok(!t.includes('SQL'));
});

test('detectLevel e detectWorkMode', () => {
  assert.equal(detectLevel('Desenvolvedor Front-end Júnior'), 'junior');
  assert.equal(detectLevel('Senior Engineer'), 'senior');
  assert.equal(detectWorkMode('Modelo híbrido em SP'), 'hybrid');
  assert.equal(detectWorkMode('Trabalho 100% remoto'), 'remote');
});

test('dedupeHash ignora acentos, caixa e pontuação', () => {
  assert.equal(dedupeHash('Desenvolvedor Front-end', 'Ação S.A.'), dedupeHash('desenvolvedor front end', 'acao s a'));
});

test('stripHtml remove tags', () => {
  assert.equal(stripHtml('<p>Olá <b>mundo</b></p>'), 'Olá mundo');
});
