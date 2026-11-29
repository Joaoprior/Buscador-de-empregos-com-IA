import { createHash } from 'crypto';
import type { JobLevel, WorkMode } from './types';

const TECHS: string[][] = [
  ['JavaScript', 'javascript', 'js'], ['TypeScript', 'typescript'], ['React', 'react', 'react.js', 'reactjs'],
  ['React Native', 'react native'], ['Angular', 'angular', 'angularjs'], ['Vue', 'vue', 'vue.js', 'vuejs'],
  ['Next.js', 'next.js', 'nextjs'], ['Node.js', 'node.js', 'nodejs', 'node'], ['Express', 'express', 'express.js'],
  ['NestJS', 'nestjs'], ['HTML', 'html', 'html5'], ['CSS', 'css', 'css3'], ['Sass', 'sass', 'scss'],
  ['Tailwind', 'tailwind', 'tailwindcss'], ['Python', 'python'], ['Django', 'django'], ['Flask', 'flask'],
  ['FastAPI', 'fastapi'], ['Java', 'java'], ['Spring', 'spring', 'spring boot'], ['Kotlin', 'kotlin'],
  ['C#', 'c#'], ['.NET', '.net', 'dotnet'], ['PHP', 'php'], ['Laravel', 'laravel'], ['Ruby', 'ruby'],
  ['Rails', 'rails', 'ruby on rails'], ['Golang', 'golang'], ['Rust', 'rust'], ['Swift', 'swift'],
  ['SQL', 'sql'], ['MySQL', 'mysql'], ['PostgreSQL', 'postgresql', 'postgres'], ['MongoDB', 'mongodb'],
  ['Redis', 'redis'], ['SQLite', 'sqlite'], ['GraphQL', 'graphql'], ['REST', 'rest', 'restful'],
  ['Docker', 'docker'], ['Kubernetes', 'kubernetes', 'k8s'], ['AWS', 'aws'], ['Azure', 'azure'],
  ['GCP', 'gcp', 'google cloud'], ['Git', 'git'], ['CI/CD', 'ci/cd', 'cicd'], ['Jest', 'jest'],
  ['Jasmine', 'jasmine'], ['Cypress', 'cypress'], ['Playwright', 'playwright'], ['Linux', 'linux'],
  ['Terraform', 'terraform'], ['Kafka', 'kafka'], ['RabbitMQ', 'rabbitmq'], ['Figma', 'figma'],
  ['Design System', 'design system'], ['Micro Front-end', 'micro front-end', 'micro frontend', 'microfrontend', 'micro frontends'],
  ['TDD', 'tdd'], ['Scrum', 'scrum'], ['Webpack', 'webpack'], ['Vite', 'vite'], ['Machine Learning', 'machine learning'],
  ['n8n', 'n8n'],
];

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
const TECH_REGEX = TECHS.map(([canonical, ...aliases]) => ({
  canonical,
  re: new RegExp(`(?<![A-Za-z0-9])(?:${aliases.map(esc).join('|')})(?![A-Za-z0-9])`, 'i'),
}));

export function extractTechs(text: string, extra: string[] = []): string[] {
  const hay = `${text}\n${extra.join('\n')}`;
  return TECH_REGEX.filter(({ re }) => re.test(hay)).map(({ canonical }) => canonical);
}

export function canonicalTech(name: string): string {
  const n = name.trim().toLowerCase();
  const hit = TECHS.find(([c, ...a]) => c.toLowerCase() === n || a.includes(n));
  return hit ? hit[0] : name.trim();
}

const strip = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Greenhouse devolve o HTML da vaga "escapado" (&lt;p&gt;...); isto o transforma em HTML de verdade antes do stripHtml. */
export function decodeHtmlEntities(text: string): string {
  const once = (t: string) =>
    t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
  const out = once(text);
  return /&lt;\/?[a-z]/i.test(out) ? once(out) : out; // conteúdo codificado duas vezes
}

export function stripHtml(html: string): string {
  return html
    .replace(/<(br|\/p|\/li|\/h\d)\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
}

export function detectLevel(title: string): JobLevel | null {
  const t = strip(title);
  if (/\b(estagi|intern|trainee|aprendiz)/.test(t)) return 'estagio';
  if (/\b(junior|jr\.?|entry)\b/.test(t)) return 'junior';
  if (/\b(senior|sr\.?|lead|especialista|staff|principal)\b/.test(t)) return 'senior';
  if (/\b(pleno|mid|pl)\b/.test(t)) return 'pleno';
  return null;
}

export function detectWorkMode(text: string, remoteFlag?: boolean): WorkMode | null {
  const t = strip(text);
  if (/hibrid|hybrid/.test(t)) return 'hybrid';
  if (remoteFlag || /remot|home ?office|work from home|anywhere|teletrabalho/.test(t)) return 'remote';
  if (/presencial|on-?site/.test(t)) return 'onsite';
  return null;
}

export function dedupeHash(title: string, company: string): string {
  const norm = (s: string) => strip(s).replace(/[^a-z0-9]+/g, ' ').trim();
  return createHash('sha1').update(`${norm(title)}|${norm(company)}`).digest('hex');
}
