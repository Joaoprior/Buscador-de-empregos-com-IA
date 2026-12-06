
import mysql, { PoolConnection, ResultSetHeader } from 'mysql2/promise';
import fs from 'fs';
import { env } from './env';

export const pool = mysql.createPool({
  host: env.DB_HOST,
  port: env.DB_PORT,
  user: env.DB_USER,
  password: env.DB_PASSWORD,
  database: env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  charset: 'utf8mb4',
  timezone: 'Z',
  dateStrings: ['DATE'],
  ...(env.DB_SSL_CA
    ? {
        ssl: {
          ca: fs.readFileSync(env.DB_SSL_CA, 'utf8'),
          rejectUnauthorized: true,
        },
      }
    : {}),
});

export async function query<T = any>(sql: string, params: unknown[] = []): Promise<T[]> {
  const [rows] = await pool.query(sql, params as any[]);
  return rows as T[];
}

export async function exec(sql: string, params: unknown[] = []): Promise<ResultSetHeader> {
  const [res] = await pool.query(sql, params as any[]);
  return res as ResultSetHeader;
}

export async function withTx<T>(fn: (c: PoolConnection) => Promise<T>): Promise<T> {
  const c = await pool.getConnection();
  try {
    await c.beginTransaction();
    const result = await fn(c);
    await c.commit();
    return result;
  } catch (e) {
    await c.rollback();
    throw e;
  } finally {
    c.release();
  }
}
