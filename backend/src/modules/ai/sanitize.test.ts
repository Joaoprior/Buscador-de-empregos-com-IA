import assert from 'node:assert/strict';
import test from 'node:test';
import { levelFromScore, normSkill, sanitizeAnalysis } from './sanitize';

test('normSkill equipara React.js e react', () => {
  assert.equal(normSkill('React.js'), normSkill('react'));
});

test('sanitizeAnalysis remove habilidades inventadas e recalcula nível', () => {
  const out = sanitizeAnalysis(
    { matchScore: 130, matchLevel: 'x', matchedSkills: ['React', 'Angular'], partialSkills: ['TypeScript', 'Jest'], missingSkills: [] },
    ['React', 'TypeScript']
  );
  assert.deepEqual(out.matchedSkills, ['React']);
  assert.deepEqual(out.partialSkills, ['TypeScript']);
  assert.ok(out.missingSkills.includes('Angular') && out.missingSkills.includes('Jest'));
  assert.equal(out.matchScore, 100);
  assert.equal(out.matchLevel, levelFromScore(100));
});
