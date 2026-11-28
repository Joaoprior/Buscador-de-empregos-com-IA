import type { ZodTypeAny, z } from 'zod';
import { env } from '../../config/env';
import { HttpError } from '../../utils/http';

interface GeminiResponse {
  candidates?: { content?: { parts?: { text?: string }[] } }[];
}

const stripFences = (s: string) => s.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');

async function callGemini(system: string, prompt: string, temperature: number): Promise<string> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${env.GEMINI_MODEL}:generateContent`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 45000);
  try {
    const res = await fetch(url, {
      method: 'POST',
      signal: ctrl.signal,
      headers: { 'content-type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY as string },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { temperature, responseMimeType: 'application/json' },
      }),
    });
    if (!res.ok) {
      if (res.status === 429) throw new HttpError(429, 'Limite de requisições da IA atingido. Tente novamente em instantes.');
      if ([400, 401, 403].includes(res.status)) throw new HttpError(502, 'A IA recusou a requisição (chave inválida, sem permissão ou modelo inexistente). Confira GEMINI_API_KEY e GEMINI_MODEL.');
      throw new HttpError(502, `Serviço de IA indisponível (HTTP ${res.status})`);
    }
    const data = (await res.json()) as GeminiResponse;
    const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('');
    if (!text) throw new HttpError(502, 'A IA retornou uma resposta vazia (possível bloqueio de segurança).');
    return text;
  } catch (e) {
    if (e instanceof HttpError) throw e;
    if ((e as Error).name === 'AbortError') throw new HttpError(504, 'Tempo esgotado ao consultar a IA');
    throw new HttpError(502, 'Falha de rede ao consultar a IA');
  } finally {
    clearTimeout(timer);
  }
}

/** Chama o Gemini pedindo JSON, valida com Zod e tenta mais uma vez se vier inválido. */
export async function generateJson<S extends ZodTypeAny>(opts: { system: string; prompt: string; schema: S; temperature?: number }): Promise<z.output<S>> {
  if (!env.GEMINI_API_KEY) throw new HttpError(503, 'IA não configurada: defina GEMINI_API_KEY no .env');
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    const prompt = attempt === 0 ? opts.prompt : `${opts.prompt}\n\nATENÇÃO: sua resposta anterior era inválida. Responda SOMENTE com JSON válido no formato solicitado.`;
    const text = await callGemini(opts.system, prompt, opts.temperature ?? 0.2);
    try {
      return opts.schema.parse(JSON.parse(stripFences(text)));
    } catch (e) {
      lastError = e;
    }
  }
  console.error('Resposta inválida da IA:', lastError);
  throw new HttpError(502, 'A IA retornou uma resposta fora do formato esperado. Tente novamente.');
}
