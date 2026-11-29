-- Remotive (vagas remotas internacionais) foi descontinuada: remove das fontes salvas pelos usuários.
UPDATE automation_settings
   SET sources = JSON_REMOVE(sources, JSON_UNQUOTE(JSON_SEARCH(sources, 'one', 'remotive')))
 WHERE sources IS NOT NULL AND JSON_SEARCH(sources, 'one', 'remotive') IS NOT NULL;
