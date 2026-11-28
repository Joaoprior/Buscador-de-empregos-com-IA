import fs from 'fs';
import path from 'path';
import mysql from 'mysql2/promise';
import { env } from '../config/env';

async function main() {
  const base = { host: env.DB_HOST, port: env.DB_PORT, user: env.DB_USER, password: env.DB_PASSWORD };

  // Tenta criar o banco (pode falhar se o usuário não tiver permissão; ok se o banco já existir)
  try {
    const admin = await mysql.createConnection(base);
    await admin.query(`CREATE DATABASE IF NOT EXISTS \`${env.DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    await admin.end();
  } catch (e) {
    console.warn('Aviso: não foi possível criar o banco automaticamente:', (e as Error).message);
  }

  const conn = await mysql.createConnection({ ...base, database: env.DB_NAME, multipleStatements: true });
  await conn.query(
    'CREATE TABLE IF NOT EXISTS schema_migrations (name VARCHAR(190) PRIMARY KEY, applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)'
  );
  const [rows] = await conn.query('SELECT name FROM schema_migrations');
  const done = new Set((rows as { name: string }[]).map((r) => r.name));

  const dir = path.resolve(__dirname, '../../../database/migrations');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
  for (const file of files) {
    if (done.has(file)) continue;
    console.log(`▶ aplicando ${file}`);
    await conn.query(fs.readFileSync(path.join(dir, file), 'utf8'));
    await conn.query('INSERT INTO schema_migrations (name) VALUES (?)', [file]);
  }
  console.log('✔ migrations em dia');
  await conn.end();
}

main().catch((e) => {
  console.error('Falha na migration:', e.message);
  process.exit(1);
});
