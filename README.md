# AI Job Hunter

Assistente de carreira com IA: busca vagas em APIs reais, calcula compatibilidade com o seu perfil (Gemini), organiza candidaturas e avisa pelo Telegram (n8n).

**Status:** backend, banco e front-end integrados (código escrito; ainda NÃO executado de ponta a ponta — veja "Estado atual"). Workflows n8n: pendentes.

## Pré-requisitos (Windows)
- Node.js 20+ · Docker Desktop (para MySQL e n8n) — ou um MySQL 8 próprio.

## Rodar tudo
```powershell
copy .env.example .env        # edite: senhas, JWT_SECRET, SERVICE_TOKEN (e as chaves quando tiver)
npm run setup                 # instala dependências (raiz, backend, frontend)
npm run db:up                 # sobe o MySQL (Docker)
npm run db:migrate            # cria as tabelas
npm run db:seed               # (opcional) usuário DEMO: demo@aijobhunter.dev / Demo@12345
npm run dev                   # sobe API (3333) + front (5173)
```
Abra http://localhost:5173. Health da API: http://localhost:3333/api/health

## Chaves (todas opcionais para começar)
| Integração | Variável | Sem a chave |
|---|---|---|
| Gemini | `GEMINI_API_KEY` (Google AI Studio) | rotas de IA respondem 503 com mensagem clara |
| Adzuna | `ADZUNA_APP_ID`, `ADZUNA_APP_KEY` | provider é ignorado (`skipped`) |
| Remotive | nenhuma | funciona sem chave |
| Greenhouse / Lever | nenhuma | sem chave; configure em Automações os identificadores das empresas consultadas |
| Telegram | `TELEGRAM_BOT_TOKEN` + seu `chat_id` | notificações ficam só no app |

## Segurança implementada
bcrypt (custo 12) · JWT em cookie httpOnly · rate limit global e por rota sensível · helmet + CORS restrito · validação Zod em todas as entradas · SQL parametrizado · upload só PDF ≤5 MB com checagem de assinatura · currículo só vai à IA com `consent=true` · chaves só no backend · nenhuma candidatura é enviada automaticamente.

## Estado atual (honesto)
- ✅ Testado: lógica pura (extração de tecnologias, deduplicação, sanitização da IA) — 6 testes (`npm --prefix backend test`).
- ⚠️ Escrito mas NÃO executado: servidor, queries MySQL, integrações HTTP (Gemini, Adzuna, Remotive, Greenhouse, Lever, Telegram). Os endpoints dessas APIs foram escritos de memória e precisam ser conferidos na documentação oficial e testados com chaves reais.
- ✅ Front-end ligado à API (login, Dashboard, vagas, detalhe com IA, perfil + PDF, Kanban, entrevistas, estudos, automações, notificações) — sintaxe verificada, mas NÃO compilado com tsc nem aberto no navegador.
- ⏳ Pendente: workflows n8n (`automation/n8n`), recuperação de senha por e-mail, Docker do app, README com screenshots.

Documentação: `docs/API.md`, `docs/INTEGRACOES.md`.
