// Funções puras (sem banco/env) para impedir que a IA "invente" habilidades do candidato.
export const normSkill = (s: string): string => {
  const n = s.toLowerCase().replace(/[\s.\-_]/g, '');
  return n.length > 4 && n.endsWith('js') ? n.slice(0, -2) : n;
};

export function levelFromScore(score: number): string {
  if (score >= 80) return 'Alta compatibilidade';
  if (score >= 60) return 'Boa compatibilidade';
  if (score >= 40) return 'Compatibilidade moderada';
  return 'Baixa compatibilidade';
}

interface AnalysisLike {
  matchScore: number;
  matchLevel?: string;
  matchedSkills: string[];
  partialSkills: string[];
  missingSkills: string[];
}

/**
 * - matchedSkills só pode conter habilidades que o candidato realmente cadastrou;
 * - o que a IA marcou como atendido mas o candidato não tem vai para missingSkills;
 * - o nível textual é recalculado a partir do score (determinístico).
 */
type Sanitized<T extends AnalysisLike> = Omit<T, 'matchScore' | 'matchLevel' | 'matchedSkills' | 'partialSkills' | 'missingSkills'> & {
  matchScore: number; matchLevel: string; matchedSkills: string[]; partialSkills: string[]; missingSkills: string[];
};

export function sanitizeAnalysis<T extends AnalysisLike>(result: T, candidateSkills: string[]): Sanitized<T> {
  const owned = new Set(candidateSkills.map(normSkill));
  const matched: string[] = [];
  const demoted: string[] = [];
  for (const s of result.matchedSkills) (owned.has(normSkill(s)) ? matched : demoted).push(s);
  const partial = result.partialSkills.filter((s) => owned.has(normSkill(s)));
  const missing = [...new Set([...result.missingSkills, ...demoted, ...result.partialSkills.filter((s) => !owned.has(normSkill(s)))])]
    .filter((s) => !owned.has(normSkill(s)));
  const score = Math.max(0, Math.min(100, Math.round(result.matchScore)));
  return { ...result, matchScore: score, matchLevel: levelFromScore(score), matchedSkills: matched, partialSkills: partial, missingSkills: missing };
}
