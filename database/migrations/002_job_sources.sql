
-- Fontes de vagas: Greenhouse, Lever, níveis e filtro Brasil.
-- Alterações separadas para garantir a ordem de criação das colunas no TiDB.

ALTER TABLE automation_settings
  ADD COLUMN greenhouse_tokens JSON NULL AFTER sources;

ALTER TABLE automation_settings
  ADD COLUMN lever_sites JSON NULL AFTER greenhouse_tokens;

ALTER TABLE automation_settings
  ADD COLUMN levels JSON NULL AFTER lever_sites;

ALTER TABLE automation_settings
  ADD COLUMN brazil_only TINYINT(1) NOT NULL DEFAULT 0 AFTER levels;

-- Remove Arbeitnow das fontes salvas pelos usuários.
UPDATE automation_settings
SET sources = JSON_REMOVE(
  sources,
  JSON_UNQUOTE(JSON_SEARCH(sources, 'one', 'arbeitnow'))
)
WHERE sources IS NOT NULL
  AND JSON_SEARCH(sources, 'one', 'arbeitnow') IS NOT NULL;
