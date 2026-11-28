import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { env } from './config/env';
import { pool } from './config/db';
import { errorHandler, notFound } from './middleware/error';
import applicationsRouter from './modules/applications/applications.routes';
import { automationRouter, internalRouter } from './modules/automation/automation.routes';
import authRouter from './modules/auth/auth.routes';
import dashboardRouter from './modules/dashboard/dashboard.routes';
import integrationsRouter from './modules/integrations/integrations.routes';
import jobsRouter from './modules/jobs/jobs.routes';
import notificationsRouter from './modules/notifications/notifications.routes';
import profileRouter from './modules/profile/profile.routes';
import resumesRouter from './modules/resumes/resumes.routes';
import studyPlansRouter from './modules/study-plans/study-plans.routes';

export const app = express();
app.disable('x-powered-by');
app.use(helmet());
app.use(cors({ origin: env.CORS_ORIGIN.split(','), credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
app.use('/api', rateLimit({ windowMs: 15 * 60 * 1000, limit: 600, standardHeaders: true, legacyHeaders: false }));

app.get('/api/health', async (_req, res) => {
  try { await pool.query('SELECT 1'); res.json({ status: 'ok', db: 'ok' }); }
  catch { res.status(503).json({ status: 'degraded', db: 'down' }); }
});

app.use('/api/auth', authRouter);
app.use('/api/profile', profileRouter);
app.use('/api/resumes', resumesRouter);
app.use('/api/jobs', jobsRouter);
app.use('/api/applications', applicationsRouter);
app.use('/api/dashboard', dashboardRouter);
app.use('/api/study-plans', studyPlansRouter);
app.use('/api/automation', automationRouter);
app.use('/api/notifications', notificationsRouter);
app.use('/api/integrations', integrationsRouter);
app.use('/api/internal', internalRouter);

app.use(notFound);
app.use(errorHandler);
