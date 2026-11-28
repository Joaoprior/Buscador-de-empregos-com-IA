import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Bookmark, BookmarkCheck, ExternalLink, Plus, Sparkles } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import ScoreBadge from '../components/ScoreBadge';
import { useToast } from '../components/toast';
import { Chips, ErrorBox, Skeleton } from '../components/ui';
import { useAsync } from '../hooks/useAsync';
import { api } from '../lib/api';
import type { Analysis, Feedback, InterviewPrep, JobDetailResponse, Question } from '../types';
import { formatDate, formatSalary, LEVEL_LABEL, MODE_LABEL } from '../utils/labels';

const List = ({ items }: { items: string[] }) => (items.length ? <ul className="clean">{items.map((x, i) => <li key={i}>{x}</li>)}</ul> : <span className="muted">—</span>);

function AnalysisView({ a }: { a: Analysis }) {
  const tone = a.matchScore >= 80 ? 'high' : a.matchScore >= 60 ? 'mid' : 'low';
  return (
    <div className="stack">
      <div className="card row between">
        <div><div className={`big-score ${tone}`}>{a.matchScore}%</div><div className="muted">{a.matchLevel}</div></div>
        <div style={{ flex: 1, minWidth: 240 }}>
          <strong>{a.applicationRecommendation}</strong>
          <p className="pre">{a.jobSummary}</p>
          {a.cached && <span className="muted">Resultado em cache (perfil não mudou desde a última análise)</span>}
        </div>
      </div>
      <div className="grid cols-3" style={{ margin: 0 }}>
        <div className="card"><h2>Habilidades compatíveis</h2><Chips items={a.matchedSkills} tone="ok" /></div>
        <div className="card"><h2>Parcialmente</h2><Chips items={a.partialSkills} tone="warn" /></div>
        <div className="card"><h2>Faltantes</h2><Chips items={a.missingSkills} tone="bad" /></div>
      </div>
      <div className="grid cols-2" style={{ margin: 0 }}>
        <div className="card"><h2>Pontos fortes</h2><List items={a.strengths} /><div className="section-title">Requisitos obrigatórios atendidos</div><List items={a.requiredMet} /></div>
        <div className="card"><h2>Pontos de atenção</h2><List items={a.gaps} /><div className="section-title">Obrigatórios não atendidos</div><List items={a.requiredUnmet} /></div>
      </div>
      <div className="grid cols-2" style={{ margin: 0 }}>
        <div className="card"><h2>Estudar</h2><Chips items={a.studyTechs} /><div className="section-title">Recomendações</div><List items={a.recommendations} /></div>
        <div className="card"><h2>Dicas</h2><div className="section-title" style={{ marginTop: 0 }}>Para a candidatura</div><List items={a.applicationTips} /><div className="section-title">Para a entrevista</div><List items={a.interviewTips} /></div>
      </div>
      <div className="card"><h2>Justificativa do score</h2><p className="pre">{a.explanation}</p></div>
    </div>
  );
}

function Practice({ jobId, q }: { jobId: number; q: Question }) {
  const toast = useToast();
  const [answer, setAnswer] = useState('');
  const [busy, setBusy] = useState(false);
  const [fb, setFb] = useState<Feedback | null>(null);
  const evaluate = async () => {
    setBusy(true);
    try { setFb(await api.post<Feedback>(`/jobs/${jobId}/interview-prep/feedback`, { question: q.question, answer })); }
    catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <div className="qa">
      <strong>{q.question}</strong>
      {q.hint && <div className="muted">Dica: {q.hint}</div>}
      <textarea style={{ marginTop: 8 }} value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="Escreva sua resposta para treinar…" />
      <button className="btn sm" style={{ marginTop: 6 }} disabled={busy || answer.trim().length < 5} onClick={evaluate}>{busy ? 'Avaliando…' : 'Avaliar resposta com IA'}</button>
      {fb && (
        <div className="infobox" style={{ marginTop: 10 }}>
          <strong>Nota: {fb.score}/10</strong>
          <div className="section-title">Pontos fortes</div><List items={fb.strengths} />
          <div className="section-title">Melhorar</div><List items={fb.improvements} />
          {fb.suggestedRewrite && <><div className="section-title">Sugestão de reescrita</div><p className="pre">{fb.suggestedRewrite}</p></>}
        </div>
      )}
    </div>
  );
}

function PrepView({ jobId, p }: { jobId: number; p: InterviewPrep }) {
  return (
    <div className="stack">
      {([['Perguntas técnicas', p.technicalQuestions], ['Perguntas comportamentais', p.behavioralQuestions], ['Perguntas sobre tecnologias', p.technologyQuestions]] as const).map(([title, qs]) => (
        <div className="card" key={title}><h2>{title} — simulação</h2>{qs.map((q, i) => <Practice key={i} jobId={jobId} q={q} />)}</div>
      ))}
      <div className="card"><h2>Sugestões de resposta (baseadas no seu perfil real)</h2>
        {p.suggestedAnswers.map((s, i) => <div className="qa" key={i}><strong>{s.question}</strong><p className="pre">{s.answer}</p></div>)}</div>
      <div className="grid cols-2" style={{ margin: 0 }}>
        <div className="card"><h2>Conceitos para revisar</h2>{p.concepts.map((c, i) => <div className="qa" key={i}><strong>{c.name}</strong><p className="pre">{c.explanation}</p></div>)}</div>
        <div className="stack">
          <div className="card"><h2>Checklist pré-entrevista</h2><List items={p.checklist} /></div>
          <div className="card"><h2>Plano de estudo pré-entrevista</h2><List items={p.preInterviewStudyPlan} /></div>
        </div>
      </div>
    </div>
  );
}

export default function JobDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const [sp, setSp] = useSearchParams();
  const tab = sp.get('tab') ?? 'vaga';
  const { data, setData, loading, error, reload } = useAsync(() => api.get<JobDetailResponse>(`/jobs/${id}`), [id]);
  const [busy, setBusy] = useState('');

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try { await fn(); } catch (e) { toast.error((e as Error).message); } finally { setBusy(''); }
  };

  if (loading && !data) return <><PageHeader title="Vaga" /><Skeleton h={200} /></>;
  if (error || !data) return <><PageHeader title="Vaga" /><ErrorBox message={error ?? 'Vaga não encontrada'} onRetry={reload} /></>;
  const { job, analysis, application, interviewPrep } = data;
  const salary = formatSalary(job.salaryMin, job.salaryMax, job.currency);

  const analyze = (force: boolean) => run('analyze', async () => {
    const a = await api.post<Analysis>(`/jobs/${job.id}/analyze`, { force });
    setData((d) => d && { ...d, analysis: a, job: { ...d.job, matchScore: a.matchScore } });
    setSp({ tab: 'analise' });
    toast.success('Análise concluída');
  });
  const prep = (force: boolean) => run('prep', async () => {
    const p = await api.post<InterviewPrep>(`/jobs/${job.id}/interview-prep`, { force });
    setData((d) => d && { ...d, interviewPrep: p });
    toast.success('Preparação gerada');
  });
  const toggleSave = () => run('save', async () => {
    await (job.saved ? api.del(`/jobs/${job.id}/save`) : api.post(`/jobs/${job.id}/save`));
    setData((d) => d && { ...d, job: { ...d.job, saved: !job.saved } });
  });
  const track = () => run('track', async () => { await api.post('/applications', { jobId: job.id, status: 'quero_candidatar' }); toast.success('Adicionada às candidaturas'); reload(); });

  return (
    <>
      <PageHeader title={job.title} subtitle={`${job.company} · ${job.location ?? 'Local não informado'}`} actions={<>
        <Link className="btn ghost" to="/vagas"><ArrowLeft size={14} /> Voltar</Link>
        <button className="btn" onClick={toggleSave} disabled={busy === 'save'}>{job.saved ? <><BookmarkCheck size={14} /> Salva</> : <><Bookmark size={14} /> Salvar</>}</button>
        {application ? <button className="btn" onClick={() => nav('/candidaturas')}>Em candidaturas ({application.status})</button> : <button className="btn" onClick={track} disabled={busy === 'track'}><Plus size={14} /> Candidatura</button>}
        <button className="btn primary" onClick={() => analyze(Boolean(analysis))} disabled={busy === 'analyze'}><Sparkles size={14} /> {busy === 'analyze' ? 'Analisando…' : analysis ? 'Reanalisar' : 'Analisar com IA'}</button>
      </>} />

      <div className="tabs">
        {[['vaga', 'Vaga'], ['analise', 'Análise de compatibilidade'], ['entrevista', 'Entrevista']].map(([k, l]) => (
          <button key={k} className={tab === k ? 'active' : ''} onClick={() => setSp({ tab: k })}>{l}</button>
        ))}
      </div>

      {tab === 'vaga' && (
        <div className="card">
          <div className="row" style={{ marginBottom: 12 }}>
            <ScoreBadge score={job.matchScore} />
            {job.workMode && <span className="chip">{MODE_LABEL[job.workMode]}</span>}
            {job.level && <span className="chip">{LEVEL_LABEL[job.level]}</span>}
            {job.contractType && <span className="chip">{job.contractType}</span>}
            <span className="muted">Publicada em {formatDate(job.postedAt)} · fonte: {job.source}</span>
            {salary && <span className="chip ok">{salary}</span>}
          </div>
          <div className="section-title" style={{ marginTop: 0 }}>Tecnologias identificadas</div><Chips items={job.techs} />
          <div className="section-title">Descrição</div>
          <p className="pre">{job.description || 'Sem descrição.'}</p>
          <a className="btn" href={job.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} /> Abrir vaga original para se candidatar</a>
        </div>
      )}

      {tab === 'analise' && (analysis ? <AnalysisView a={analysis} /> : (
        <div className="empty"><Sparkles size={32} /><h2>Sem análise ainda</h2><p>Compare esta vaga com o seu perfil. Preencha seu <Link to="/perfil" style={{ color: 'var(--accent)' }}>perfil</Link> antes para um resultado fiel.</p></div>
      ))}

      {tab === 'entrevista' && (interviewPrep ? (
        <>
          <div className="row" style={{ marginBottom: 12 }}><button className="btn sm" disabled={busy === 'prep'} onClick={() => prep(true)}>{busy === 'prep' ? 'Gerando…' : 'Gerar novamente'}</button></div>
          <PrepView jobId={job.id} p={interviewPrep} />
        </>
      ) : (
        <div className="empty"><Sparkles size={32} /><h2>Prepare-se para esta entrevista</h2><p>A IA gera perguntas, simulação, respostas baseadas no seu perfil real, checklist e plano de estudo.</p>
          <button className="btn primary" disabled={busy === 'prep'} onClick={() => prep(false)}>{busy === 'prep' ? 'Gerando…' : 'Gerar preparação'}</button></div>
      ))}
    </>
  );
}
