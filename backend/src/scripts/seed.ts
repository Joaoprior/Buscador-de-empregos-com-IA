// DADOS DE DEMONSTRAÇÃO — claramente identificados (usuário is_demo=1, candidaturas is_demo=1).
// Não cria vagas falsas: as vagas vêm somente das APIs reais.
import bcrypt from 'bcryptjs';
import { exec, pool, query } from '../config/db';

async function main() {
  const email = 'demo@aijobhunter.dev';
  if ((await query('SELECT id FROM users WHERE email=?', [email])).length) {
    console.log('Seed já aplicado.');
    return;
  }
  const hash = await bcrypt.hash('Demo@12345', 10);
  const u = await exec('INSERT INTO users (name,email,password_hash,is_demo) VALUES (?,?,?,1)', ['Usuário Demo', email, hash]);
  const id = u.insertId;

  await exec(
    `INSERT INTO user_profiles (user_id,summary,desired_roles,desired_techs,locations,work_modes,contract_types,salary_min,salary_max)
     VALUES (?,?,?,?,?,?,?,?,?)`,
    [id, '[DEMO] Desenvolvedor júnior front-end/full stack em busca da primeira oportunidade.',
     JSON.stringify(['Desenvolvedor Front-end', 'Desenvolvedor Full Stack']),
     JSON.stringify(['React', 'TypeScript', 'Node.js']),
     JSON.stringify(['São Paulo', 'Remoto']),
     JSON.stringify(['remote', 'hybrid']),
     JSON.stringify(['CLT', 'PJ']), 3000, 5000]
  );

  const skills: [string, 'declared' | 'practiced' | 'proven'][] = [
    ['JavaScript', 'proven'], ['React', 'proven'], ['HTML', 'proven'], ['CSS', 'proven'],
    ['Git', 'practiced'], ['Node.js', 'practiced'], ['SQL', 'practiced'], ['TypeScript', 'declared'],
  ];
  for (const [name, level] of skills) {
    await exec('INSERT INTO user_skills (user_id,name,kind,level) VALUES (?,?,?,?)', [id, name, 'technical', level]);
  }
  await exec('INSERT INTO languages (user_id,name,level) VALUES (?,?,?)', [id, 'Inglês', 'Intermediário']);
  await exec('INSERT INTO projects (user_id,name,description,techs) VALUES (?,?,?,?)',
    [id, '[DEMO] Projeto de exemplo', 'Aplicação web de demonstração.', JSON.stringify(['React', 'Node.js'])]);

  const apps: [string, string, string][] = [
    ['Front-end Jr', 'Empresa Demo A', 'candidatado'],
    ['Full Stack Jr', 'Empresa Demo C', 'entrevista'],
    ['Desenvolvedor Web', 'Empresa Demo D', 'quero_candidatar'],
  ];
  for (const [i, [title, company, status]] of apps.entries()) {
    const a = await exec(
      'INSERT INTO applications (user_id,job_title,company,status,position,is_demo,notes) VALUES (?,?,?,?,?,1,?)',
      [id, title, company, status, i, '[DEMO] candidatura fictícia']
    );
    await exec('INSERT INTO application_history (application_id,from_status,to_status) VALUES (?,NULL,?)', [a.insertId, status]);
  }
  console.log(`✔ Seed aplicado. Login demo: ${email} / Demo@12345`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => pool.end());
