import { createHash } from 'crypto';
import { z } from 'zod';
import { query, withTx } from '../../config/db';
import { HttpError } from '../../utils/http';

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'use YYYY-MM-DD').nullable().optional();
const text = (max: number) => z.string().trim().max(max);
const strList = (max: number) => z.array(z.string().trim().min(1).max(max)).max(30).default([]);

export const profileSchema = z.object({
  summary: text(4000).default(''),
  desiredRoles: strList(100),
  desiredTechs: strList(60),
  locations: strList(100),
  workModes: z.array(z.enum(['remote', 'hybrid', 'onsite'])).default([]),
  contractTypes: strList(40),
  salaryMin: z.number().int().nonnegative().nullable().default(null),
  salaryMax: z.number().int().nonnegative().nullable().default(null),
  experiences: z.array(z.object({
    company: text(200).min(1), role: text(200).min(1), startDate: date, endDate: date, description: text(4000).default(''),
  })).max(30).default([]),
  education: z.array(z.object({
    institution: text(200).min(1), course: text(200).min(1), status: text(40).nullable().optional(), endDate: date,
  })).max(20).default([]),
  projects: z.array(z.object({
    name: text(200).min(1), description: text(4000).default(''), techs: strList(60), url: text(500).nullable().optional(),
  })).max(30).default([]),
  skills: z.array(z.object({
    name: text(80).min(1), kind: z.enum(['technical', 'soft']).default('technical'),
    level: z.enum(['declared', 'practiced', 'proven']).default('declared'), evidence: text(500).nullable().optional(),
  })).max(100).default([]),
  languages: z.array(z.object({ name: text(80).min(1), level: text(40).nullable().optional() })).max(15).default([]),
  certifications: z.array(z.object({
    name: text(200).min(1), issuer: text(200).nullable().optional(), year: z.number().int().min(1950).max(2100).nullable().optional(),
  })).max(30).default([]),
});
export type ProfileInput = z.infer<typeof profileSchema>;

export async function getProfile(userId: number) {
  const [user] = await query<{ id: number; name: string; email: string }>('SELECT id, name, email FROM users WHERE id=?', [userId]);
  if (!user) throw new HttpError(404, 'Usuário não encontrado');
  const [p] = await query('SELECT * FROM user_profiles WHERE user_id=?', [userId]);
  const [experiences, education, projects, skills, languages, certifications] = await Promise.all([
    query('SELECT company, role, start_date, end_date, description FROM experiences WHERE user_id=? ORDER BY id', [userId]),
    query('SELECT institution, course, status, end_date FROM education WHERE user_id=? ORDER BY id', [userId]),
    query('SELECT name, description, techs, url FROM projects WHERE user_id=? ORDER BY id', [userId]),
    query('SELECT name, kind, level, evidence FROM user_skills WHERE user_id=? ORDER BY id', [userId]),
    query('SELECT name, level FROM languages WHERE user_id=? ORDER BY id', [userId]),
    query('SELECT name, issuer, issued_year FROM certifications WHERE user_id=? ORDER BY id', [userId]),
  ]);
  return {
    user,
    summary: (p?.summary ?? '') as string,
    desiredRoles: (p?.desired_roles ?? []) as string[],
    desiredTechs: (p?.desired_techs ?? []) as string[],
    locations: (p?.locations ?? []) as string[],
    workModes: (p?.work_modes ?? []) as ('remote' | 'hybrid' | 'onsite')[],
    contractTypes: (p?.contract_types ?? []) as string[],
    salaryMin: (p?.salary_min ?? null) as number | null,
    salaryMax: (p?.salary_max ?? null) as number | null,
    experiences: experiences.map((e) => ({ company: e.company, role: e.role, startDate: e.start_date, endDate: e.end_date, description: e.description ?? '' })),
    education: education.map((e) => ({ institution: e.institution, course: e.course, status: e.status, endDate: e.end_date })),
    projects: projects.map((x) => ({ name: x.name, description: x.description ?? '', techs: (x.techs ?? []) as string[], url: x.url })),
    skills: skills.map((s) => ({ name: s.name as string, kind: s.kind as 'technical' | 'soft', level: s.level as 'declared' | 'practiced' | 'proven', evidence: s.evidence as string | null })),
    languages: languages.map((l) => ({ name: l.name, level: l.level })),
    certifications: certifications.map((c) => ({ name: c.name, issuer: c.issuer, year: c.issued_year })),
  };
}
export type Profile = Awaited<ReturnType<typeof getProfile>>;

export async function saveProfile(userId: number, d: ProfileInput) {
  await withTx(async (c) => {
    await c.query(
      `INSERT INTO user_profiles (user_id, summary, desired_roles, desired_techs, locations, work_modes, contract_types, salary_min, salary_max)
       VALUES (?,?,?,?,?,?,?,?,?)
       ON DUPLICATE KEY UPDATE summary=VALUES(summary), desired_roles=VALUES(desired_roles), desired_techs=VALUES(desired_techs),
         locations=VALUES(locations), work_modes=VALUES(work_modes), contract_types=VALUES(contract_types),
         salary_min=VALUES(salary_min), salary_max=VALUES(salary_max)`,
      [userId, d.summary, JSON.stringify(d.desiredRoles), JSON.stringify(d.desiredTechs), JSON.stringify(d.locations),
       JSON.stringify(d.workModes), JSON.stringify(d.contractTypes), d.salaryMin, d.salaryMax]
    );
    for (const t of ['experiences', 'education', 'projects', 'user_skills', 'languages', 'certifications']) {
      await c.query(`DELETE FROM ${t} WHERE user_id=?`, [userId]);
    }
    for (const e of d.experiences)
      await c.query('INSERT INTO experiences (user_id, company, role, start_date, end_date, description) VALUES (?,?,?,?,?,?)',
        [userId, e.company, e.role, e.startDate ?? null, e.endDate ?? null, e.description]);
    for (const e of d.education)
      await c.query('INSERT INTO education (user_id, institution, course, status, end_date) VALUES (?,?,?,?,?)',
        [userId, e.institution, e.course, e.status ?? null, e.endDate ?? null]);
    for (const p of d.projects)
      await c.query('INSERT INTO projects (user_id, name, description, techs, url) VALUES (?,?,?,?,?)',
        [userId, p.name, p.description, JSON.stringify(p.techs), p.url ?? null]);
    const seen = new Set<string>();
    for (const s of d.skills) {
      const k = s.name.toLowerCase();
      if (seen.has(k)) continue;
      seen.add(k);
      await c.query('INSERT INTO user_skills (user_id, name, kind, level, evidence) VALUES (?,?,?,?,?)',
        [userId, s.name, s.kind, s.level, s.evidence ?? null]);
    }
    for (const l of d.languages)
      await c.query('INSERT INTO languages (user_id, name, level) VALUES (?,?,?)', [userId, l.name, l.level ?? null]);
    for (const x of d.certifications)
      await c.query('INSERT INTO certifications (user_id, name, issuer, issued_year) VALUES (?,?,?,?)',
        [userId, x.name, x.issuer ?? null, x.year ?? null]);
  });
}

const LEVEL_LABEL = { proven: 'comprovada', practiced: 'praticada', declared: 'declarada, sem comprovação' } as const;

/** Texto do candidato enviado à IA. Mantém a distinção entre habilidade comprovada, praticada e apenas declarada. */
export function candidateText(p: Profile): string {
  const L: string[] = ['PERFIL DO CANDIDATO'];
  if (p.summary) L.push(`Resumo: ${p.summary}`);
  if (p.desiredRoles.length) L.push(`Cargos desejados: ${p.desiredRoles.join(', ')}`);
  L.push('Habilidades (nível de evidência):');
  for (const s of p.skills) L.push(`- ${s.name} [${s.kind === 'soft' ? 'comportamental' : 'técnica'}; ${LEVEL_LABEL[s.level]}]${s.evidence ? ` — ${s.evidence}` : ''}`);
  if (!p.skills.length) L.push('- (nenhuma cadastrada)');
  if (p.experiences.length) {
    L.push('Experiência profissional:');
    for (const e of p.experiences) L.push(`- ${e.role} em ${e.company} (${e.startDate ?? '?'} a ${e.endDate ?? 'atual'}): ${e.description}`);
  } else L.push('Experiência profissional: nenhuma cadastrada');
  if (p.education.length) L.push('Formação:', ...p.education.map((e) => `- ${e.course} — ${e.institution}${e.status ? ` (${e.status})` : ''}`));
  if (p.projects.length) {
    L.push('Projetos (as tecnologias listadas NÃO implicam domínio):');
    for (const x of p.projects) L.push(`- ${x.name}: ${x.description} [tecnologias: ${x.techs.join(', ')}]`);
  }
  if (p.languages.length) L.push(`Idiomas: ${p.languages.map((l) => `${l.name}${l.level ? ` (${l.level})` : ''}`).join(', ')}`);
  if (p.certifications.length) L.push(`Certificações: ${p.certifications.map((c) => c.name).join(', ')}`);
  return L.join('\n');
}

export const profileHash = (p: Profile): string => createHash('sha1').update(candidateText(p)).digest('hex');
