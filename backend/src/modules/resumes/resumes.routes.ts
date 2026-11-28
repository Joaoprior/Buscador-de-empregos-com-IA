import path from 'path';
import { Router } from 'express';
import multer from 'multer';
import pdfParse = require('pdf-parse/lib/pdf-parse.js');
import { exec } from '../../config/db';
import { requireAuth } from '../../middleware/auth';
import { asyncHandler, HttpError, uid } from '../../utils/http';
import { generateJson } from '../ai/gemini';
import { resumePrompt, SYSTEM } from '../ai/prompts';
import { resumeSchema } from '../ai/schemas';

const router = Router();
router.use(requireAuth);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => (file.mimetype === 'application/pdf' ? cb(null, true) : cb(new HttpError(400, 'Envie um arquivo PDF'))),
});

const toDate = (v: string | null): string | null => {
  if (!v) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  if (/^\d{4}-\d{2}$/.test(v)) return `${v}-01`;
  if (/^\d{4}$/.test(v)) return `${v}-01-01`;
  return null;
};

/** Extrai texto do PDF, envia à IA (somente com consentimento) e devolve uma PRÉVIA. Nada é salvo no perfil aqui. */
router.post('/upload', upload.single('file'), asyncHandler(async (req, res) => {
  if (req.body?.consent !== 'true') throw new HttpError(400, 'É necessário autorizar o envio do conteúdo do currículo à IA (consent=true).');
  const f = req.file;
  if (!f) throw new HttpError(400, 'Nenhum arquivo enviado (campo "file")');
  if (f.buffer.subarray(0, 5).toString('latin1') !== '%PDF-') throw new HttpError(400, 'O arquivo não é um PDF válido');

  let text: string;
  try { text = (await pdfParse(f.buffer)).text.trim(); } catch { throw new HttpError(422, 'Não foi possível ler o PDF'); }
  if (text.length < 80) throw new HttpError(422, 'Não foi possível extrair texto do PDF (talvez seja uma imagem escaneada).');

  const x = await generateJson({ system: SYSTEM, schema: resumeSchema, prompt: resumePrompt(text.slice(0, 30000)) });
  const r = await exec('INSERT INTO resumes (user_id, filename, text_content) VALUES (?,?,?)', [uid(req), path.basename(f.originalname).slice(0, 255), text]);

  // Mesmo formato do PUT /api/profile; habilidades extraídas entram como "declaradas" (o usuário revisa e ajusta).
  res.json({
    resumeId: r.insertId,
    preview: {
      summary: x.summary,
      experiences: x.experiences.map((e) => ({ ...e, startDate: toDate(e.startDate), endDate: toDate(e.endDate) })),
      education: x.education.map((e) => ({ ...e, endDate: toDate(e.endDate) })),
      projects: x.projects,
      skills: x.skills.map((s) => ({ name: s.name, kind: s.kind, level: 'declared' as const })),
      languages: x.languages,
      certifications: x.certifications,
    },
    notice: 'Revise os dados antes de salvar: a IA pode errar. Confirme com PUT /api/profile.',
  });
}));

export default router;
