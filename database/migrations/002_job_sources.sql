-- Fontes de vagas: identificadores de empresas (Greenhouse/Lever), filtros de nível e Brasil por usuário.
-- Aditiva: não apaga dados. Vagas já gravadas de outras fontes (inclusive arbeitnow) continuam no histórico.
ALTER TABLE automation_settings
  ADD COLUMN greenhouse_tokens JSON NULL AFTER sources,
  ADD COLUMN lever_sites JSON NULL AFTER greenhouse_tokens,
  ADD COLUMN levels JSON NULL AFTER lever_sites,
  ADD COLUMN brazil_only TINYINT(1) NOT NULL DEFAULT 0 AFTER levels;

-- Arbeitnow foi descontinuada: remove das fontes salvas pelos usuários.
UPDATE automation_settings
   SET sources = JSON_REMOVE(sources, JSON_UNQUOTE(JSON_SEARCH(sources, 'one', 'arbeitnow')))
 WHERE sources IS NOT NULL AND JSON_SEARCH(sources, 'one', 'arbeitnow') IS NOT NULL;
