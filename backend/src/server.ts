import { app } from './app';
import { pool } from './config/db';
import { env } from './config/env';

const server = app.listen(env.PORT, () => {
  console.log(`✔ API em http://localhost:${env.PORT}  (health: /api/health)`);
  if (!env.GEMINI_API_KEY) console.warn('⚠ GEMINI_API_KEY não definida: recursos de IA retornarão 503.');
});

const shutdown = () => server.close(() => pool.end().then(() => process.exit(0)));
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
