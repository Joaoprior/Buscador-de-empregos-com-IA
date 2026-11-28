import { FormEvent, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { KanbanSquare, List, Plus, Trash2 } from 'lucide-react';
import EmptyState from '../components/EmptyState';
import PageHeader from '../components/PageHeader';
import { useToast } from '../components/toast';
import { Drawer, ErrorBox, Field, Modal, SkeletonCards } from '../components/ui';
import { useAsync } from '../hooks/useAsync';
import { api, qs } from '../lib/api';
import { Application, ApplicationDetail, AppStatus, STATUSES } from '../types';
import { formatDate, formatDateTime, STATUS_LABEL, toLocalInput } from '../utils/labels';

interface Form { jobTitle: string; company: string; url: string; status: AppStatus; appliedAt: string; salaryOffered: string; notes: string }
const blank: Form = { jobTitle: '', company: '', url: '', status: 'interessado', appliedAt: '', salaryOffered: '', notes: '' };
const body = (f: Form) => ({
  jobTitle: f.jobTitle, company: f.company, url: f.url || undefined, status: f.status,
  appliedAt: f.appliedAt || null, salaryOffered: f.salaryOffered ? Number(f.salaryOffered) : null, notes: f.notes || null,
});

function AppForm({ f, setF }: { f: Form; setF: (f: Form) => void }) {
  const s = <K extends keyof Form>(k: K, v: Form[K]) => setF({ ...f, [k]: v });
  return (
    <div className="form-grid">
      <Field label="Cargo"><input required value={f.jobTitle} onChange={(e) => s('jobTitle', e.target.value)} /></Field>
      <Field label="Empresa"><input required value={f.company} onChange={(e) => s('company', e.target.value)} /></Field>
      <Field label="Status"><select value={f.status} onChange={(e) => s('status', e.target.value as AppStatus)}>{STATUSES.map((x) => <option key={x} value={x}>{STATUS_LABEL[x]}</option>)}</select></Field>
      <Field label="Data da candidatura"><input type="date" value={f.appliedAt} onChange={(e) => s('appliedAt', e.target.value)} /></Field>
      <Field label="Link da vaga"><input type="url" value={f.url} onChange={(e) => s('url', e.target.value)} placeholder="https://…" /></Field>
      <Field label="Salário oferecido"><input type="number" min={0} value={f.salaryOffered} onChange={(e) => s('salaryOffered', e.target.value)} /></Field>
      <div className="full"><Field label="Observações"><textarea value={f.notes} onChange={(e) => s('notes', e.target.value)} /></Field></div>
    </div>
  );
}

function Detail({ id, onClose, onChanged }: { id: number; onClose: () => void; onChanged: () => void }) {
  const toast = useToast();
  const { data, reload } = useAsync(() => api.get<ApplicationDetail>(`/applications/${id}`), [id]);
  const [f, setF] = useState<Form>(blank);
  const [ev, setEv] = useState({ scheduledAt: toLocalInput(), kind: 'Entrevista', location: '' });
  const [rem, setRem] = useState({ text: '', dueAt: toLocalInput() });

  useEffect(() => {
    if (data) setF({ jobTitle: data.jobTitle, company: data.company, url: data.url ?? '', status: data.status, appliedAt: data.appliedAt ?? '', salaryOffered: data.salaryOffered?.toString() ?? '', notes: data.notes ?? '' });
  }, [data]);

  const act = async (fn: () => Promise<unknown>, ok?: string) => {
    try { await fn(); if (ok) toast.success(ok); reload(); onChanged(); } catch (e) { toast.error((e as Error).message); }
  };

  return (
    <Drawer title={data ? `${data.jobTitle} — ${data.company}` : 'Candidatura'} onClose={onClose}>
      {!data ? <SkeletonCards n={2} /> : (
        <div className="stack">
          {data.isDemo && <div className="infobox">Registro de demonstração (DEMO).</div>}
          <form onSubmit={(e: FormEvent) => { e.preventDefault(); act(() => api.put(`/applications/${id}`, body(f)), 'Salvo'); }}>
            <AppForm f={f} setF={setF} />
            <div className="row between" style={{ marginTop: 12 }}>
              <button type="button" className="btn danger" onClick={() => { if (confirm('Excluir esta candidatura?')) act(async () => { await api.del(`/applications/${id}`); onClose(); }, 'Excluída'); }}><Trash2 size={14} /> Excluir</button>
              <button className="btn primary">Salvar</button>
            </div>
          </form>

          <div className="card">
            <h2>Entrevistas</h2>
            {data.events.map((e) => (
              <div className="job-row" key={e.id}><div><strong>{e.kind}</strong><div className="job-meta">{formatDateTime(e.scheduledAt)}{e.location ? ` · ${e.location}` : ''}</div></div>
                <button className="btn ghost sm danger-text" onClick={() => act(() => api.del(`/applications/${id}/events/${e.id}`))}><Trash2 size={14} /></button></div>
            ))}
            <div className="form-grid" style={{ marginTop: 10 }}>
              <Field label="Data e hora"><input type="datetime-local" value={ev.scheduledAt} onChange={(e) => setEv({ ...ev, scheduledAt: e.target.value })} /></Field>
              <Field label="Tipo"><input value={ev.kind} onChange={(e) => setEv({ ...ev, kind: e.target.value })} /></Field>
              <div className="full"><Field label="Local / link"><input value={ev.location} onChange={(e) => setEv({ ...ev, location: e.target.value })} /></Field></div>
            </div>
            <button className="btn sm" style={{ marginTop: 8 }} onClick={() => act(() => api.post(`/applications/${id}/events`, { scheduledAt: new Date(ev.scheduledAt).toISOString(), kind: ev.kind || 'Entrevista', location: ev.location || null }), 'Entrevista registrada')}><Plus size={14} /> Registrar entrevista</button>
          </div>

          <div className="card">
            <h2>Lembretes</h2>
            {data.reminders.map((r) => (
              <div className="job-row" key={r.id}><div><span style={{ textDecoration: r.done ? 'line-through' : 'none' }}>{r.text}</span><div className="job-meta">{formatDateTime(r.dueAt)}</div></div>
                <button className="btn sm" onClick={() => act(() => api.patch(`/applications/reminders/${r.id}`, { done: !r.done }))}>{r.done ? 'Reabrir' : 'Concluir'}</button></div>
            ))}
            <div className="form-grid" style={{ marginTop: 10 }}>
              <Field label="Lembrete"><input value={rem.text} onChange={(e) => setRem({ ...rem, text: e.target.value })} placeholder="Ex.: fazer follow-up" /></Field>
              <Field label="Quando"><input type="datetime-local" value={rem.dueAt} onChange={(e) => setRem({ ...rem, dueAt: e.target.value })} /></Field>
            </div>
            <button className="btn sm" style={{ marginTop: 8 }} disabled={!rem.text.trim()} onClick={() => act(async () => { await api.post(`/applications/${id}/reminders`, { text: rem.text, dueAt: new Date(rem.dueAt).toISOString() }); setRem({ ...rem, text: '' }); }, 'Lembrete criado')}><Plus size={14} /> Criar lembrete</button>
          </div>

          <div className="card">
            <h2>Histórico</h2>
            {data.history.map((h, i) => (
              <div className="job-row" key={i}><span>{h.from ? `${STATUS_LABEL[h.from as AppStatus] ?? h.from} → ` : ''}<strong>{STATUS_LABEL[h.to as AppStatus] ?? h.to}</strong>{h.note ? ` · ${h.note}` : ''}</span><span className="muted">{formatDateTime(h.at)}</span></div>
            ))}
          </div>
          {data.jobId && <Link className="btn" to={`/vagas/${data.jobId}`}>Ver vaga e análise</Link>}
        </div>
      )}
    </Drawer>
  );
}

export default function Applications() {
  const toast = useToast();
  const [view, setView] = useState<'kanban' | 'list'>('kanban');
  const [q, setQ] = useState('');
  const [openId, setOpenId] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState<Form>(blank);
  const [dragId, setDragId] = useState<number | null>(null);
  const [over, setOver] = useState<AppStatus | null>(null);
  const { data, setData, loading, error, reload } = useAsync(() => api.get<Application[]>(`/applications${qs({ q })}`), [q]);

  const move = async (id: number, status: AppStatus) => {
    const prev = data;
    setData((d) => d && d.map((a) => (a.id === id ? { ...a, status } : a)));
    try { await api.patch(`/applications/${id}/status`, { status }); reload(); }
    catch (e) { setData(prev); toast.error((e as Error).message); }
  };

  const create = async (e: FormEvent) => {
    e.preventDefault();
    try { await api.post('/applications', body(form)); toast.success('Candidatura criada'); setCreating(false); setForm(blank); reload(); }
    catch (err) { toast.error((err as Error).message); }
  };

  const items = data ?? [];
  return (
    <>
      <PageHeader title="Minhas candidaturas" subtitle="Arraste os cards entre as colunas para mudar o status" actions={<>
        <input style={{ width: 200 }} placeholder="Filtrar…" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className={`btn ${view === 'kanban' ? 'primary' : ''}`} onClick={() => setView('kanban')}><KanbanSquare size={14} /> Kanban</button>
        <button className={`btn ${view === 'list' ? 'primary' : ''}`} onClick={() => setView('list')}><List size={14} /> Lista</button>
        <button className="btn primary" onClick={() => setCreating(true)}><Plus size={14} /> Nova</button>
      </>} />

      {error && <ErrorBox message={error} onRetry={reload} />}
      {loading && !data && <SkeletonCards n={3} />}
      {data && items.length === 0 && !q && <EmptyState icon={KanbanSquare} title="Nenhuma candidatura" description="Crie uma candidatura ou adicione vagas a partir da busca." />}

      {data && (items.length > 0 || q) && view === 'kanban' && (
        <div className="kanban">
          {STATUSES.map((st) => {
            const col = items.filter((a) => a.status === st);
            return (
              <div key={st} className={`kcol ${over === st ? 'over' : ''}`}
                onDragOver={(e) => { e.preventDefault(); setOver(st); }} onDragLeave={() => setOver(null)}
                onDrop={() => { setOver(null); if (dragId !== null) { const a = items.find((x) => x.id === dragId); if (a && a.status !== st) move(dragId, st); } setDragId(null); }}>
                <h3>{STATUS_LABEL[st]} <span>{col.length}</span></h3>
                {col.map((a) => (
                  <div key={a.id} className="kcard" draggable onDragStart={() => setDragId(a.id)} onClick={() => setOpenId(a.id)}>
                    <strong>{a.jobTitle}</strong>
                    <div className="job-meta">{a.company}</div>
                    <div className="row" style={{ marginTop: 6 }}>
                      {a.appliedAt && <span className="chip">{formatDate(a.appliedAt)}</span>}
                      {a.salaryOffered ? <span className="chip ok">R$ {a.salaryOffered.toLocaleString('pt-BR')}</span> : null}
                      {a.isDemo && <span className="chip warn">DEMO</span>}
                    </div>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      )}

      {data && items.length > 0 && view === 'list' && (
        <div className="card" style={{ overflowX: 'auto' }}>
          <table className="table">
            <thead><tr><th>Cargo</th><th>Empresa</th><th>Status</th><th>Candidatura</th><th>Salário</th></tr></thead>
            <tbody>{items.map((a) => (
              <tr className="click" key={a.id} onClick={() => setOpenId(a.id)}>
                <td>{a.jobTitle}</td><td>{a.company}</td><td>{STATUS_LABEL[a.status]}</td><td>{formatDate(a.appliedAt)}</td><td>{a.salaryOffered ? `R$ ${a.salaryOffered.toLocaleString('pt-BR')}` : '—'}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}

      {creating && (
        <Modal title="Nova candidatura" onClose={() => setCreating(false)}>
          <form onSubmit={create}><AppForm f={form} setF={setForm} /><div className="row" style={{ marginTop: 14, justifyContent: 'flex-end' }}><button type="button" className="btn" onClick={() => setCreating(false)}>Cancelar</button><button className="btn primary">Criar</button></div></form>
        </Modal>
      )}
      {openId !== null && <Detail id={openId} onClose={() => setOpenId(null)} onChanged={reload} />}
    </>
  );
}
