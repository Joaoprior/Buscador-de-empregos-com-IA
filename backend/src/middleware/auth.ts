import { timingSafeEqual } from 'crypto';
import jwt from 'jsonwebtoken';
import type { RequestHandler } from 'express';
import { env } from '../config/env';
import { HttpError } from '../utils/http';

export const COOKIE_NAME = 'token';
export const COOKIE_OPTS = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: env.NODE_ENV === 'production',
  maxAge: 7 * 24 * 60 * 60 * 1000,
  path: '/',
};

export function signToken(userId: number): string {
  return jwt.sign({ sub: String(userId) }, env.JWT_SECRET, { expiresIn: '7d' });
}

export const requireAuth: RequestHandler = (req, _res, next) => {
  const header = req.headers.authorization;
  const token: string | undefined =
    req.cookies?.[COOKIE_NAME] ?? (header?.startsWith('Bearer ') ? header.slice(7) : undefined);
  if (!token) throw new HttpError(401, 'Não autenticado');
  try {
    const payload = jwt.verify(token, env.JWT_SECRET) as jwt.JwtPayload;
    req.userId = Number(payload.sub);
    next();
  } catch {
    throw new HttpError(401, 'Sessão inválida ou expirada');
  }
};

// Autenticação máquina-a-máquina (n8n -> backend)
export const requireService: RequestHandler = (req, _res, next) => {
  const given = Buffer.from(req.header('x-service-token') ?? '');
  const expected = Buffer.from(env.SERVICE_TOKEN);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    throw new HttpError(401, 'Token de serviço inválido');
  }
  next();
};
