import { useEffect, useState } from 'react';
import { Play, Save, Send } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import { useToast } from '../components/toast';
import { ErrorBox, Field, Skeleton, TagInput } from '../components/ui';
import { useAsync } from '../hooks/useAsync';
import { api } from '../lib/api';
import type { AutomationRun, AutomationSettings, IntegrationStatus, Level, ProviderInfo, WorkMode } from '../types';
import { formatDateTime, LEVEL_LABEL, MODE_LABEL, normalizeSlug } from '../utils/labels';

interface Runs { enabled: boolean; lastRunAt: string | null; nextRunAt: string | null; runs: AutomationRun[] }

export default function Automation() {
  const toast = useToast();
  const settings = useAsync(() => api.get<AutomationSettings>('/automation/settings'), []);
  const runs = useAsync(() => api.get<Runs>('/automation/runs'), []);
  const status = useAsync(() => api.get<IntegrationStatus>('/integrations/status'), []);
  const providers = useAsync(() => api.get<ProviderInfo[]>('/jobs/providers'), []);
  const [f, setF] = useState<AutomationSettings | null>(null);
  const [chatId, setChatId] = useState('');
  const [running, setRunning] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => { if (settings.data) setF(settings.data); }, [settings.data]);

  if (settings.loading && !f) return <><PageHeader title="Automações" /><Skeleton h={240} /></>;
  if (settings.error || !f) return <><PageHeader title="Automações" /><ErrorBox message={settings.error ?? 'Erro'} onRetry={settings.reload} /></>;
  const set = <K extends keyof AutomationSettings>(k: K, v: AutomationSettings[K]) => setF({ ...f, [k]: v });
  const toggle = <T,>(arr: T[], v: T, on: boolean) => (on ? [...arr, v] : arr.filter((x) => x !== v));

  const save = async () => {
    setSaving(true);
    try { await api.put('/automation/settings', f); toast.success('Configurações salvas'); runs.reload(); }
    catch (e) { toast.error((e as Error).message); } finally { setSaving(false); }
  };
  const run = async () => {
    setRunning(true);
    try {
      const r = await api.post<{ found: number; new: number; analyzed: number; notified: number; errors: string[] }>('/automation/run');
      toast.success(`Execução concluída: ${r.new} novas, ${r.analyzed} analisadas, ${r.notified} notificações`);
      if (r.errors.length) toast.error(r.errors[0]);
    } catch (e) { toast.error((e as Error).message); } finally { setRunning(false); runs.reload(); }
  };
  const tg = async (fn: () => Promise<unknown>, ok: string) => { try { await fn(); toast.success(ok); status.reload(); } catch (e) { toast.error((e as Error).message); } };

  return (
    <>
      <PageHeader title="Configuração de automações" subtitle="Busca, análise por IA e notificações" actions={<>
        <button className="btn" onClick={run} disabled={running}><Play size={14} /> {running ? 'Executando…' : 'Executar agora'}</button>
        <button className="btn primary" onClick={save} disabled={saving}><Save size={14} /> Salvar</button>
      </>} />
      <div className="infobox">“Executar agora” roda a busca completa sob demanda. A execução <strong>agendada</strong> depende dos workflows do n8n (pasta <code>automation/n8n</code>) estarem ativos e chamando <code>/api/internal/automation/run-due</code>.</div>

      <div className="stack">
        <section className="card">
          <h2>Integrações</h2>
          <div className="row">
            <span className={`chip ${status.data?.gemini.configured ? 'ok' : 'bad'}`}>Gemini {status.data?.gemini.configured ? `(${status.data.gemini.model})` : 'não configurado'}</span>
            {providers.data?.map((p) => <span key={p.name} className={`chip ${p.configured ? 'ok' : 'warn'}`}>{p.label}{p.configured ? '' : ' (sem chave)'}</span>)}
            <span className={`chip ${status.data?.telegram.botConfigured ? 'ok' : 'warn'}`}>Bot Telegram {status.data?.telegram.botConfigured ? 'ok' : 'sem token'}</span>
          </div>
        </section>

        <section className="card">
          <h2>Busca automática</h2>
          <div className="form-grid">
            <label className="check"><input type="checkbox" checked={f.enabled} onChange={(e) => set('enabled', e.target.checked)} /> Ativar busca automática</label>
            <Field label="Frequência (horas)"><input type="number" min={1} max={168} value={f.frequencyHours} onChange={(e) => set('frequencyHours', Number(e.target.value))} /></Field>
            <Field label="Cargos"><TagInput value={f.roles} onChange={(v) => set('roles', v)} /></Field>
            <Field label="Palavras-chave"><TagInput value={f.keywords} onChange={(v) => set('keywords', v)} /></Field>
            <Field label="Localizações"><TagInput value={f.locations} onChange={(v) => set('locations', v)} /></Field>
            <Field label="Limite de vagas analisadas por execução"><input type="number" min={1} max={50} value={f.maxAnalyze} onChange={(e) => set('maxAnalyze', Number(e.target.value))} /></Field>
            <div className="full"><span className="muted">Modalidades</span><div className="row">{(Object.keys(MODE_LABEL) as WorkMode[]).map((m) => (
              <label className="check" key={m}><input type="checkbox" checked={f.workModes.includes(m)} onChange={(e) => set('workModes', toggle(f.workModes, m, e.target.checked))} /> {MODE_LABEL[m]}</label>))}</div></div>
            <div className="full"><span className="muted">Nível das vagas</span><div className="row">{(Object.keys(LEVEL_LABEL) as Level[]).map((l) => (
              <label className="check" key={l}><input type="checkbox" checked={f.levels.includes(l)} onChange={(e) => set('levels', toggle(f.levels, l, e.target.checked))} /> {LEVEL_LABEL[l]}</label>))}
              <label className="check"><input type="checkbox" checked={f.brazilOnly} onChange={(e) => set('brazilOnly', e.target.checked)} /> Somente vagas do Brasil</label></div>
              <span className="muted">Sem nível marcado, todas as vagas são mantidas. Com “Júnior”/“Estágio”, vagas sênior, pleno, especialista, coordenação e gerência são descartadas.</span></div>
            <div className="full"><span className="muted">Fontes de vagas</span>
              <div className="row">{providers.data?.map((p) => (
                <label className="check" key={p.name}><input type="checkbox" checked={f.sources.includes(p.name)} onChange={(e) => set('sources', toggle(f.sources, p.name, e.target.checked))} /> {p.label}</label>))}</div>
              {f.sources.includes('greenhouse') && (
                <Field label="Greenhouse — empresas (board tokens)">
                  <TagInput value={f.greenhouseTokens} onChange={(v) => set('greenhouseTokens', [...new Set(v.map(normalizeSlug))])} placeholder="ex.: nubank (ou cole a URL boards.greenhouse.io/…)" />
                </Field>)}
              {f.sources.includes('lever') && (
                <Field label="Lever — empresas (site slugs)">
                  <TagInput value={f.leverSites} onChange={(v) => set('leverSites', [...new Set(v.map(normalizeSlug))])} placeholder="ex.: palantir (ou cole a URL jobs.lever.co/…)" />
                </Field>)}
              <span className="muted">Greenhouse e Lever consultam as páginas de carreira de empresas específicas e não exigem chave; informe o identificador que aparece na URL da página de vagas (boards.greenhouse.io/<strong>token</strong> · jobs.lever.co/<strong>slug</strong>).</span>
            </div>
            <Field label="Compatibilidade mínima (%)"><input type="number" min={0} max={100} value={f.minMatch} onChange={(e) => set('minMatch', Number(e.target.value))} /></Field>
            <Field label="Alertar no Telegram a partir de (%)"><input type="number" min={0} max={100} value={f.notifyMinMatch} onChange={(e) => set('notifyMinMatch', Number(e.target.value))} /></Field>
            <label className="check"><input type="checkbox" checked={f.notifyTelegram} onChange={(e) => set('notifyTelegram', e.target.checked)} /> Notificar pelo Telegram</label>
          </div>
        </section>

        <section className="card">
          <h2>Telegram</h2>
          <p className="muted">Envie uma mensagem ao seu bot e abra <code>https://api.telegram.org/bot&lt;TOKEN&gt;/getUpdates</code> para ver seu <code>chat.id</code>.</p>
          <div className="row">
            <input style={{ maxWidth: 240 }} placeholder="chat_id (numérico)" value={chatId} onChange={(e) => setChatId(e.target.value)} />
            <button className="btn" disabled={!chatId} onClick={() => tg(() => api.put('/integrations/telegram', { chatId, enabled: true }), 'Telegram vinculado')}>Vincular</button>
            <button className="btn" disabled={!status.data?.telegram.linked} onClick={() => tg(() => api.post('/integrations/telegram/test'), 'Mensagem de teste enviada')}><Send size={14} /> Testar</button>
            <button className="btn ghost danger-text" disabled={!status.data?.telegram.linked} onClick={() => tg(() => api.del('/integrations/telegram'), 'Desvinculado')}>Desvincular</button>
            <span className="muted">{status.data?.telegram.linked ? 'Vinculado' : 'Não vinculado'}</span>
          </div>
        </section>

        <section className="card">
          <h2>Histórico de execuções</h2>
          <p className="muted">Última: {runs.data?.lastRunAt ? formatDateTime(runs.data.lastRunAt) : '—'} · Próxima: {runs.data?.nextRunAt ? formatDateTime(runs.data.nextRunAt) : '—'}</p>
          <div style={{ overflowX: 'auto' }}>
            <table className="table">
              <thead><tr><th>Início</th><th>Origem</th><th>Status</th><th>Encontradas</th><th>Novas</th><th>Analisadas</th><th>Notif.</th><th>Erros</th></tr></thead>
              <tbody>{runs.data?.runs.map((r) => (
                <tr key={r.id}><td>{formatDateTime(r.startedAt)}</td><td>{r.trigger === 'manual' ? 'manual' : 'agendada'}</td>
                  <td><span className={`chip ${r.status === 'success' ? 'ok' : r.status === 'error' ? 'bad' : 'warn'}`}>{r.status}</span></td>
                  <td>{r.found}</td><td>{r.new}</td><td>{r.analyzed}</td><td>{r.notified}</td><td className="muted" title={r.errors.join('\n')}>{r.errors.length || '—'}</td></tr>
              ))}</tbody>
            </table>
            {!runs.data?.runs.length && <p className="muted">Nenhuma execução ainda.</p>}
          </div>
        </section>
      </div>
    </>
  );
}
