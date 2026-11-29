// Identificadores de empresas nas páginas de carreira (Greenhouse board token / Lever site slug).
export const SLUG_RE = /^[a-z0-9][a-z0-9._-]{0,63}$/i;

/**
 * Aceita o identificador puro ("stripe") ou a URL da página de carreiras
 * (https://boards.greenhouse.io/stripe, https://job-boards.greenhouse.io/stripe, https://jobs.lever.co/palantir,
 * https://jobs.eu.lever.co/leverdemo/<id>/apply) e devolve só o identificador.
 */
export function normalizeSlug(input: string): string {
  const raw = input.trim();
  const m = raw.match(/^(?:https?:\/\/)?(?:[a-z0-9-]+\.)*(?:greenhouse\.io|lever\.co)\/(?:embed\/job_board\?for=)?([^/?#\s]+)/i);
  const forParam = raw.match(/[?&]for=([^&#\s]+)/i); // https://boards.greenhouse.io/embed/job_board?for=<token>
  return (forParam?.[1] ?? m?.[1] ?? raw).trim();
}

export const isValidSlug = (s: string): boolean => SLUG_RE.test(s);

/** "acme-corp" -> "Acme Corp" (Greenhouse/Lever não devolvem o nome da empresa na listagem). */
export function prettifySlug(slug: string): string {
  return slug.replace(/[-_.]+/g, ' ').trim().replace(/\b\w/g, (c) => c.toUpperCase()) || slug;
}
