-- Remove do banco as vagas já gravadas de fontes descontinuadas (arbeitnow e remotive: vagas de fora do Brasil).
-- Preserva vagas ligadas a candidaturas (applications), que guardam cargo/empresa por conta própria.
-- Efeito colateral esperado: análises de IA, preparações de entrevista e "vagas salvas" dessas vagas também são apagadas (ON DELETE CASCADE).
DELETE FROM jobs
 WHERE source IN ('arbeitnow', 'remotive')
   AND id NOT IN (SELECT job_id FROM applications WHERE job_id IS NOT NULL);
