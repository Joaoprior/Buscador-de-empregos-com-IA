# Integrações — como configurar e o que precisa ser verificado

> Os endpoints abaixo foram implementados a partir do que conheço das APIs, **sem acesso à documentação durante o desenvolvimento**. Confira cada um antes de confiar.

- **Gemini**: crie a chave em Google AI Studio → `GEMINI_API_KEY`. Endpoint usado: `POST https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL}:generateContent` (header `x-goog-api-key`, `responseMimeType: application/json`). Confirme o nome do modelo atual e os limites do plano gratuito; ajuste `GEMINI_MODEL`.
- **Adzuna**: cadastre-se em developer.adzuna.com → App ID/Key. Usa `/v1/api/jobs/{pais}/search/1`. Confirme se o país `br` está disponível e os limites de chamadas.
- **Remotive**: `GET https://remotive.com/api/remote-jobs?search=`. Confirme termos de uso/frequência recomendada (há cache de 30 min no backend).
- **Arbeitnow**: `GET https://www.arbeitnow.com/api/job-board-api` (sem parâmetro de busca; filtramos localmente). Foco em vagas na Europa.
- **Telegram**: crie o bot no @BotFather → `TELEGRAM_BOT_TOKEN`. Descubra seu `chat_id` enviando uma mensagem ao bot e abrindo `https://api.telegram.org/bot<TOKEN>/getUpdates`; cadastre em `PUT /api/integrations/telegram`.
- **Vagas brasileiras**: Gupy/Vagas.com/LinkedIn não têm API pública adequada; sem scraping. Alternativa prevista: cadastro manual de vaga por URL.
