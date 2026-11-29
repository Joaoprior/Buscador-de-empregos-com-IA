import { FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bookmark, BookmarkCheck, ExternalLink, Plus, RefreshCw, Search } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import ScoreBadge from '../components/ScoreBadge';
import { useToast } from '../components/toast';
import { Chips, ErrorBox, Field, SkeletonCards } from '../components/ui';
import EmptyState from '../components/EmptyState';
import { useAsync } from '../hooks/useAsync';
import { api, qs } from '../lib/api';
import type { Job, Paged, SearchReport } from '../types';
import { formatDate, formatSalary, LEVEL_LABEL, MODE_LABEL } from '../utils/labels';

const EMPTY = { q: '', location: '', mode: '', level: '', techs: '', minMatch: '', sinceDays: '', onlySaved: false, onlyNew: false };

export default function Jobs() {
  const toast = useToast();
  const nav = useNavigate();
  const [filters, setFilters] = useState(EMPTY);
  const [applied, setApplied] = useState(EMPTY);
  const [page, setPage] = useState(1);
  const [searching, setSearching] = useState(false);
  const [report, setReport] = useState<SearchReport | null>(null);

  const { data, setData, loading, error, reload } = useAsync(
    () => api.get<Paged<Job>>(`/jobs${qs({ ...applied, page, pageSize: 15 })}`), [JSON.stringify(applied), page]
  );

  const set = <K extends keyof typeof EMPTY>(k: K, v: (typeof EMPTY)[K]) => setFilters((f) => ({ ...f, [k]: v }));
  const apply = (e?: FormEvent) => { e?.preventDefault(); setPage(1); setApplied(filters); };

  const fetchFromSources = async () => {
    setSearching(true); setReport(null);
    try {
      const r = await api.post<SearchReport>('/jobs/search', { q: filters.q || undefined, location: filters.location || undefined });
      setReport(r);
      toast.success(`${r.found} vagas encontradas, ${r.inserted} novas salvas`);
      setPage(1); setApplied(filters); reload();
    } catch (e) { toast.error((e as Error).message); } finally { setSearching(false); }
  };

  const toggleSave = async (j: Job) => {
    try {
      await (j.saved ? api.del(`/jobs/${j.id}/save`) : api.post(`/jobs/${j.id}/save`));
      setData((d) => d && { ...d, items: d.items.map((x) => (x.id === j.id ? { ...x, saved: !j.saved } : x)) });
    } catch (e) { toast.error((e as Error).message); }
  };

  const track = async (j: Job) => {
    try {
      await api.post('/applications', { jobId: j.id, status: 'quero_candidatar' });
      toast.success('Adicionada às candidaturas');
      nav('/candidaturas');
    } catch (e) { toast.error((e as Error).message); }
  };

  return (
    <>
      <PageHeader title="Buscar vagas" subtitle="Vagas de fontes reais, salvas no seu banco" actions={
        <button className="btn primary" onClick={fetchFromSources} disabled={searching}><RefreshCw size={14} className={searching ? 'spin' : ''} /> {searching ? 'Buscando…' : 'Buscar nas fontes'}</button>
      } />

      <form className="card filters" onSubmit={apply}>
        <Field label="Cargo / palavra-chave"><input value={filters.q} onChange={(e) => set('q', e.target.value)} placeholder="ex.: react" /></Field>
        <Field label="Localização"><input value={filters.location} onChange={(e) => set('location', e.target.value)} placeholder="ex.: São Paulo" /></Field>
        <Field label="Modalidade">
          <select value={filters.mode} onChange={(e) => set('mode', e.target.value)}><option value="">Todas</option>{Object.entries(MODE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        </Field>
        <Field label="Nível">
          <select value={filters.level} onChange={(e) => set('level', e.target.value)}><option value="">Todos</option>{Object.entries(LEVEL_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        </Field>
        <Field label="Tecnologias" hint="separe por vírgula"><input value={filters.techs} onChange={(e) => set('techs', e.target.value)} placeholder="React, TypeScript" /></Field>
        <Field label="Compat. mínima (%)"><input type="number" min={0} max={100} value={filters.minMatch} onChange={(e) => set('minMatch', e.target.value)} /></Field>
        <Field label="Publicadas nos últimos (dias)"><input type="number" min={1} value={filters.sinceDays} onChange={(e) => set('sinceDays', e.target.value)} /></Field>
        <div className="row">
          <label className="check"><input type="checkbox" checked={filters.onlySaved} onChange={(e) => set('onlySaved', e.target.checked)} /> Salvas</label>
          <label className="check"><input type="checkbox" checked={filters.onlyNew} onChange={(e) => set('onlyNew', e.target.checked)} /> Novas</label>
          <button className="btn"><Search size={14} /> Filtrar</button>
          <button type="button" className="btn ghost" onClick={() => { setFilters(EMPTY); setApplied(EMPTY); setPage(1); }}>Limpar</button>
        </div>
      </form>

      {report && report.providers.some((p) => p.status !== 'ok' || p.warnings?.length) && (
        <div className="infobox">{report.providers.filter((p) => p.status !== 'ok' || p.warnings?.length).map((p) => p.status === 'ok' ? `${p.name}: parcial (${p.warnings!.join('; ')})` : `${p.name}: ${p.status === 'skipped' ? 'ignorada (' + p.error + ')' : 'erro (' + p.error + ')'}`).join(' · ')}</div>
      )}

      {error && <ErrorBox message={error} onRetry={reload} />}
      {loading && !data && <SkeletonCards n={4} />}
      {data && data.items.length === 0 && (
        <EmptyState icon={Search} title="Nenhuma vaga encontrada" description="Ajuste os filtros ou clique em “Buscar nas fontes” para trazer vagas das APIs." />
      )}

      {data?.items.map((j) => {
        const salary = formatSalary(j.salaryMin, j.salaryMax, j.currency);
        return (
          <article className="card job-card" key={j.id}>
            <div>
              <h3><Link to={`/vagas/${j.id}`}>{j.title}</Link> {j.isNew && <span className="chip ok">nova</span>}</h3>
              <div className="job-meta">
                {j.company} · {j.location ?? 'Local não informado'}{j.workMode ? ` · ${MODE_LABEL[j.workMode]}` : ''}{j.level ? ` · ${LEVEL_LABEL[j.level]}` : ''} · {formatDate(j.postedAt)} · fonte: {j.source}{salary ? ` · ${salary}` : ''}
              </div>
              <div style={{ marginTop: 8 }}><Chips items={j.techs.slice(0, 8)} /></div>
              {j.summary && <p>{j.summary}</p>}
            </div>
            <div className="job-actions">
              <ScoreBadge score={j.matchScore} />
              <Link className="btn sm" to={`/vagas/${j.id}`}>Detalhes</Link>
              <button className="btn sm" onClick={() => toggleSave(j)}>{j.saved ? <><BookmarkCheck size={14} /> Salva</> : <><Bookmark size={14} /> Salvar</>}</button>
              <button className="btn sm" onClick={() => track(j)}><Plus size={14} /> Candidatura</button>
              <a className="btn sm ghost" href={j.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} /> Original</a>
            </div>
          </article>
        );
      })}

      {data && data.totalPages > 1 && (
        <div className="pagination">
          <button className="btn sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Anterior</button>
          <span className="muted">Página {data.page} de {data.totalPages} · {data.total} vagas</span>
          <button className="btn sm" disabled={page >= data.totalPages} onClick={() => setPage(page + 1)}>Próxima</button>
        </div>
      )}
    </>
  );
}
