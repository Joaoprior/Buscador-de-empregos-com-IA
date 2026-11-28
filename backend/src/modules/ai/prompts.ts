export const SYSTEM = `Você é um assistente de carreira para tecnologia. Responda sempre em português do Brasil e SOMENTE com JSON válido, no formato pedido.
REGRAS INVIOLÁVEIS:
- Use exclusivamente as informações do PERFIL e da VAGA fornecidos. Nunca invente experiências, cargos, certificações, empresas, projetos ou habilidades do candidato.
- Habilidade só conta como atendida se estiver listada nas habilidades do candidato. Tecnologia que aparece apenas em um projeto NÃO implica domínio.
- Habilidades com evidência "declarada" valem menos que "praticada" ou "comprovada"; trate-as como parcialmente atendidas quando for o caso.
- Não invente links, URLs ou nomes de cursos específicos; cite apenas tópicos e documentação oficial pelo nome.
- Se faltar informação, diga que falta em vez de supor.`;

const trunc = (s: string, n: number) => (s.length > n ? `${s.slice(0, n)}…` : s);

export const jobBlock = (j: { title: string; company: string; location?: string | null; description?: string | null; techs?: string[] | null }) =>
  `VAGA\nCargo: ${j.title}\nEmpresa: ${j.company}\nLocal: ${j.location ?? 'não informado'}\nTecnologias detectadas: ${(j.techs ?? []).join(', ') || 'nenhuma'}\nDescrição:\n${trunc(j.description ?? '', 12000)}`;

export const analysisPrompt = (candidate: string, job: string) => `${candidate}\n\n${job}\n
Analise a compatibilidade do candidato com a vaga. Responda com este JSON:
{"matchScore": 0-100, "matchedSkills": [], "partialSkills": [], "missingSkills": [], "requiredMet": [], "requiredUnmet": [], "strengths": [], "gaps": [], "studyTechs": [], "recommendations": [], "applicationTips": [], "interviewTips": [], "applicationRecommendation": "Recomendado | Recomendado com ressalvas | Não recomendado", "jobSummary": "resumo da vaga em 2-3 frases focado no que importa a este candidato", "explanation": "justificativa detalhada do score"}
matchedSkills: apenas tecnologias da vaga que o candidato LISTOU. partialSkills: listadas como "declarada" ou relacionadas parcialmente. missingSkills: exigidas pela vaga e ausentes no perfil.`;

export const interviewPrompt = (candidate: string, job: string) => `${candidate}\n\n${job}\n
Prepare o candidato para a entrevista desta vaga. Responda com este JSON:
{"technicalQuestions":[{"question":"","hint":""}],"behavioralQuestions":[{"question":"","hint":""}],"technologyQuestions":[{"question":"","hint":""}],"suggestedAnswers":[{"question":"","answer":""}],"concepts":[{"name":"","explanation":""}],"checklist":[],"preInterviewStudyPlan":[]}
Gere 5 perguntas técnicas, 4 comportamentais e 4 sobre tecnologias da vaga. Nas suggestedAnswers (3 a 5), use APENAS fatos reais do perfil; se o candidato não tem experiência no ponto, a resposta deve ser honesta (ex.: o que já estudou/praticou e como pretende aprender).`;

export const feedbackPrompt = (candidate: string, job: string, question: string, answer: string) => `${candidate}\n\n${job}\n
PERGUNTA DE ENTREVISTA: ${question}\nRESPOSTA DO CANDIDATO: ${trunc(answer, 4000)}\n
Avalie a resposta. Responda com este JSON:
{"score": 0-10, "strengths": [], "improvements": [], "suggestedRewrite": "versão melhorada da resposta usando SOMENTE fatos presentes na resposta e no perfil"}`;

export const studyPrompt = (candidate: string, skills: { skill: string; freq: number }[]) => `${candidate}\n\nTECNOLOGIAS RECORRENTES NAS VAGAS ANALISADAS QUE FALTAM NO PERFIL:\n${skills.map((s) => `- ${s.skill} (em ${s.freq} vagas)`).join('\n')}\n
Crie conteúdo de estudo para cada tecnologia, considerando o nível atual do candidato. Responda com este JSON:
{"items":[{"technology":"","reason":"por que estudar, considerando o perfil","resources":["tópicos e documentação oficial, sem URLs"],"exercises":[],"project":"projeto prático curto","estimatedWeeks":2}]}`;

export const resumePrompt = (text: string) => `Extraia os dados estruturados do currículo abaixo. NÃO invente nada; deixe vazio ou null o que não estiver no texto. Datas no formato YYYY-MM ou YYYY-MM-DD (ou null).
Responda com este JSON:
{"summary":"","experiences":[{"company":"","role":"","startDate":null,"endDate":null,"description":""}],"education":[{"institution":"","course":"","status":null,"endDate":null}],"projects":[{"name":"","description":"","techs":[],"url":null}],"skills":[{"name":"","kind":"technical|soft"}],"languages":[{"name":"","level":null}],"certifications":[{"name":"","issuer":null,"year":null}]}

CURRÍCULO:
${text}`;
