import { Link } from 'react-router-dom';
import { MessageSquareText } from 'lucide-react';
import EmptyState from '../components/EmptyState';
import PageHeader from '../components/PageHeader';
import ScoreBadge from '../components/ScoreBadge';
import { ErrorBox, SkeletonCards } from '../components/ui';
import { useAsync } from '../hooks/useAsync';
import { api } from '../lib/api';
import type { Job, Paged, Reminder } from '../types';
import { formatDateTime } from '../utils/labels';

export default function Interviews() {
  const saved = useAsync(() => api.get<Paged<Job>>('/jobs?onlySaved=true&pageSize=50'), []);
  const good = useAsync(() => api.get<Paged<Job>>('/jobs?minMatch=60&pageSize=50'), []);
  const rem = useAsync(() => api.get<Reminder[]>('/applications/reminders'), []);

  const jobs = new Map<number, Job>();
  [...(saved.data?.items ?? []), ...(good.data?.items ?? [])].forEach((j) => jobs.set(j.id, j));
  const list = [...jobs.values()].sort((a, b) => (b.matchScore ?? -1) - (a.matchScore ?? -1));
  const loading = (saved.loading || good.loading) && !list.length;

  return (
    <>
      <PageHeader title="Preparação para entrevistas" subtitle="Escolha uma vaga (salva ou com boa compatibilidade) para gerar perguntas, simular e treinar respostas" />
      {(saved.error || good.error) && <ErrorBox message={(saved.error || good.error) as string} onRetry={() => { saved.reload(); good.reload(); }} />}
      {loading && <SkeletonCards n={3} />}
      {!loading && !list.length && <EmptyState icon={MessageSquareText} title="Nenhuma vaga para treinar" description="Salve vagas ou analise-as com IA para elas aparecerem aqui." />}
      <div className="grid cols-2">
        <div>
          {list.map((j) => (
            <div className="card job-card" key={j.id}>
              <div><h3>{j.title}</h3><div className="job-meta">{j.company}{j.saved ? ' · salva' : ''}</div></div>
              <div className="job-actions"><ScoreBadge score={j.matchScore} /><Link className="btn primary sm" to={`/vagas/${j.id}?tab=entrevista`}>Preparar</Link></div>
            </div>
          ))}
        </div>
        <div className="card" style={{ alignSelf: 'start' }}>
          <h2>Lembretes pendentes</h2>
          {rem.data?.length ? rem.data.map((r) => <div className="job-row" key={r.id}><div>{r.text}<div className="job-meta">{r.company ?? ''}</div></div><span className="muted">{formatDateTime(r.dueAt)}</span></div>) : <span className="muted">Nenhum lembrete.</span>}
        </div>
      </div>
    </>
  );
}
