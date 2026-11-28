import { useState } from 'react';
import { GraduationCap, Sparkles } from 'lucide-react';
import EmptyState from '../components/EmptyState';
import PageHeader from '../components/PageHeader';
import { useToast } from '../components/toast';
import { Chips, ErrorBox, Progress, SkeletonCards } from '../components/ui';
import { useAsync } from '../hooks/useAsync';
import { api } from '../lib/api';
import type { StudyItem, StudyPlan } from '../types';
import { formatDate } from '../utils/labels';

const PRIO = { alta: 'Alta', media: 'Média', baixa: 'Baixa' } as const;
const ST = { pendente: 'Pendente', em_andamento: 'Em andamento', concluido: 'Concluído' } as const;

export default function StudyPlans() {
  const toast = useToast();
  const { data, loading, error, reload } = useAsync(() => api.get<StudyPlan[]>('/study-plans'), []);
  const [busy, setBusy] = useState(false);

  const generate = async () => {
    setBusy(true);
    try { await api.post('/study-plans/generate'); toast.success('Plano gerado'); reload(); }
    catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  };
  const update = async (it: StudyItem, patch: { progress?: number; status?: StudyItem['status'] }) => {
    try { await api.patch(`/study-plans/items/${it.id}`, patch); reload(); } catch (e) { toast.error((e as Error).message); }
  };

  const plan = data?.[0];
  return (
    <>
      <PageHeader title="Plano de estudos" subtitle="Baseado nas lacunas que mais aparecem nas vagas que você analisou" actions={
        <button className="btn primary" onClick={generate} disabled={busy}><Sparkles size={14} /> {busy ? 'Gerando…' : 'Gerar novo plano'}</button>} />
      {error && <ErrorBox message={error} onRetry={reload} />}
      {loading && !data && <SkeletonCards n={3} />}
      {data && !plan && <EmptyState icon={GraduationCap} title="Nenhum plano ainda" description="Analise algumas vagas com IA e clique em “Gerar novo plano”." />}
      {plan && (
        <>
          <p className="muted">{plan.title} · {plan.analysesConsidered} análises consideradas</p>
          <div className="stack">
            {plan.items.map((it) => (
              <div className="card" key={it.id}>
                <div className="row between">
                  <h2 style={{ margin: 0 }}>{it.technology} <span className={`prio ${it.priority}`}>· prioridade {PRIO[it.priority]}</span></h2>
                  <span className="muted">Em {it.frequency} vagas · meta: {formatDate(it.targetDate)}</span>
                </div>
                <p>{it.reason}</p>
                {it.content && (
                  <div className="grid cols-3" style={{ margin: 0 }}>
                    <div><div className="section-title" style={{ marginTop: 0 }}>Conteúdo</div><Chips items={it.content.resources} /></div>
                    <div><div className="section-title" style={{ marginTop: 0 }}>Exercícios</div><ul className="clean">{it.content.exercises.map((x, i) => <li key={i}>{x}</li>)}</ul></div>
                    <div><div className="section-title" style={{ marginTop: 0 }}>Projeto prático</div><p className="pre">{it.content.project || '—'}</p></div>
                  </div>
                )}
                <div className="row" style={{ marginTop: 12 }}>
                  <div style={{ flex: 1, minWidth: 160 }}><Progress value={it.progress} /></div>
                  <span className="muted">{it.progress}% · {ST[it.status]}{it.startedAt ? ` · início ${formatDate(it.startedAt)}` : ''}</span>
                  <input type="range" min={0} max={100} step={10} value={it.progress} style={{ width: 140 }} onChange={(e) => update(it, { progress: Number(e.target.value) })} />
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </>
  );
}
