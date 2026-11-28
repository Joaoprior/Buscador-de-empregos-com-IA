import { env } from '../../config/env';
import { exec, query } from '../../config/db';
import { HttpError } from '../../utils/http';
import { getJobRow } from '../jobs/jobs.service';
import { candidateText, getProfile, profileHash } from '../profile/profile.service';
import { generateJson } from './gemini';
import { feedbackPrompt, interviewPrompt, jobBlock, analysisPrompt, SYSTEM, studyPrompt } from './prompts';
import { analysisSchema, feedbackSchema, interviewPrepSchema, studyContentSchema } from './schemas';
import { sanitizeAnalysis } from './sanitize';

async function load(userId: number, jobId: number) {
  const job = await getJobRow(jobId);
  if (!job) throw new HttpError(404, 'Vaga não encontrada');
  const profile = await getProfile(userId);
  if (!profile.skills.length && !profile.summary && !profile.experiences.length) {
    throw new HttpError(422, 'Preencha seu perfil (habilidades, resumo ou experiências) antes de usar a IA.');
  }
  return { job, profile, hash: profileHash(profile) };
}

export async function analyzeJob(userId: number, jobId: number, force = false) {
  const { job, profile, hash } = await load(userId, jobId);

  if (!force) {
    const [cached] = await query('SELECT * FROM job_analysis WHERE user_id=? AND job_id=? AND profile_hash=?', [userId, jobId, hash]);
    if (cached) return { ...cached.result, matchScore: cached.match_score, matchLevel: cached.match_level, cached: true, analyzedAt: cached.updated_at };
  }

  const raw = await generateJson({
    system: SYSTEM, schema: analysisSchema,
    prompt: analysisPrompt(candidateText(profile), jobBlock({ ...job, techs: job.techs })),
  });
  const result = sanitizeAnalysis(raw, profile.skills.map((s) => s.name));

  await exec(
    `INSERT INTO job_analysis (user_id, job_id, profile_hash, match_score, match_level, result, model)
     VALUES (?,?,?,?,?,?,?)
     ON DUPLICATE KEY UPDATE profile_hash=VALUES(profile_hash), match_score=VALUES(match_score),
       match_level=VALUES(match_level), result=VALUES(result), model=VALUES(model)`,
    [userId, jobId, hash, result.matchScore, result.matchLevel, JSON.stringify(result), env.GEMINI_MODEL]
  );
  return { ...result, cached: false, analyzedAt: new Date().toISOString() };
}

export async function getAnalysis(userId: number, jobId: number) {
  const [a] = await query('SELECT * FROM job_analysis WHERE user_id=? AND job_id=?', [userId, jobId]);
  return a ? { ...a.result, matchScore: a.match_score, matchLevel: a.match_level, analyzedAt: a.updated_at } : null;
}

export async function getInterviewPrep(userId: number, jobId: number) {
  const [p] = await query('SELECT content, created_at FROM interview_preps WHERE user_id=? AND job_id=?', [userId, jobId]);
  return p ? { ...p.content, generatedAt: p.created_at } : null;
}

export async function generateInterviewPrep(userId: number, jobId: number, force = false) {
  const { job, profile, hash } = await load(userId, jobId);
  if (!force) {
    const [c] = await query('SELECT content, created_at FROM interview_preps WHERE user_id=? AND job_id=? AND profile_hash=?', [userId, jobId, hash]);
    if (c) return { ...c.content, generatedAt: c.created_at, cached: true };
  }
  const content = await generateJson({
    system: SYSTEM, schema: interviewPrepSchema, temperature: 0.5,
    prompt: interviewPrompt(candidateText(profile), jobBlock(job)),
  });
  await exec(
    `INSERT INTO interview_preps (user_id, job_id, profile_hash, content) VALUES (?,?,?,?)
     ON DUPLICATE KEY UPDATE profile_hash=VALUES(profile_hash), content=VALUES(content), created_at=CURRENT_TIMESTAMP`,
    [userId, jobId, hash, JSON.stringify(content)]
  );
  return { ...content, cached: false };
}

export async function answerFeedback(userId: number, jobId: number, question: string, answer: string) {
  const { job, profile } = await load(userId, jobId);
  return generateJson({
    system: SYSTEM, schema: feedbackSchema, temperature: 0.3,
    prompt: feedbackPrompt(candidateText(profile), jobBlock(job), question, answer),
  });
}

export async function studyContent(userId: number, skills: { skill: string; freq: number }[]) {
  const profile = await getProfile(userId);
  return generateJson({ system: SYSTEM, schema: studyContentSchema, temperature: 0.4, prompt: studyPrompt(candidateText(profile), skills) });
}
