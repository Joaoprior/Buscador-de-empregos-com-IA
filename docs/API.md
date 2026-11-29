# API (prefixo /api) — autenticação por cookie httpOnly `token` (ou `Authorization: Bearer`)

**Auth** `POST /auth/register|login|logout|change-password` · `GET|PATCH /auth/me`
**Perfil** `GET|PUT /profile` (PUT substitui o perfil inteiro) · `POST /resumes/upload` (multipart: `file` PDF + `consent=true`; devolve PRÉVIA, nada é salvo até o PUT /profile)
**Vagas** `GET /jobs` (filtros: q, company, location, mode, level, source, sinceDays, techs=a,b, minSalary, minMatch, onlySaved, onlyNew, page, pageSize) · `POST /jobs/search` {q, location, providers[]?, limit?} (sem `providers`, usa as fontes salvas em Automações) · `GET /jobs/providers` ({name, label, configured, requiresIdentifiers}) · `GET /jobs/:id` · `POST|DELETE /jobs/:id/save` · `POST /jobs/:id/analyze` {force?} · `POST /jobs/:id/interview-prep` · `POST /jobs/:id/interview-prep/feedback` {question, answer}
**Candidaturas** `GET|POST /applications` · `GET|PUT|DELETE /applications/:id` · `PATCH /applications/:id/status` {status, position?} (drag&drop) · `POST /applications/:id/events` · `POST /applications/:id/reminders` · `GET /applications/reminders` · `PATCH /applications/reminders/:rid`
**Dashboard** `GET /dashboard` (tudo calculado no MySQL)
**Estudos** `POST /study-plans/generate` · `GET /study-plans` · `PATCH /study-plans/items/:id`
**Automação** `GET|PUT /automation/settings` · `POST /automation/run` · `GET /automation/runs`
**Notificações** `GET /notifications` · `POST /notifications/read-all|:id/read`
**Integrações** `GET /integrations/status` · `PUT|DELETE /integrations/telegram` {chatId} · `POST /integrations/telegram/test`
**Interno (n8n, header `x-service-token`)** `POST /internal/automation/run-due` · `/internal/reports/daily` · `/internal/reminders/check` · `/internal/notifications/dispatch`
`GET /health`
