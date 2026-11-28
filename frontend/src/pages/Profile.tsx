import { ChangeEvent, useEffect, useState } from 'react';
import { FileUp, Save } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import { useToast } from '../components/toast';
import { ErrorBox, Field, ListEditor, Skeleton, TagInput } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useAsync } from '../hooks/useAsync';
import { api } from '../lib/api';
import type { Profile as ProfileT, ProfileForm, WorkMode } from '../types';
import { MODE_LABEL, SKILL_LEVEL_LABEL } from '../utils/labels';

type Preview = Partial<ProfileForm>;
const uniq = <T,>(cur: T[], add: T[], key: (x: T) => string) => { const seen = new Set(cur.map(key)); return [...cur, ...add.filter((x) => !seen.has(key(x)))]; };
const num = (v: string): number | null => (v === '' ? null : Number(v));

function Section({ title, children, hint }: { title: string; children: React.ReactNode; hint?: string }) {
  return <section className="card"><h2>{title}</h2>{hint && <p className="muted" style={{ marginTop: -8 }}>{hint}</p>}{children}</section>;
}

export default function Profile() {
  const toast = useToast();
  const { user, setUser } = useAuth();
  const { data, loading, error, reload } = useAsync(() => api.get<ProfileT>('/profile'), []);
  const [f, setF] = useState<ProfileForm | null>(null);
  const [acct, setAcct] = useState({ name: '', email: '' });
  const [saving, setSaving] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [consent, setConsent] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);

  useEffect(() => {
    if (data) { const { user: _u, ...rest } = data; setF(rest); setAcct({ name: data.user.name, email: data.user.email }); }
  }, [data]);

  if (loading && !f) return <><PageHeader title="Meu perfil profissional" /><Skeleton h={300} /></>;
  if (error || !f) return <><PageHeader title="Meu perfil profissional" /><ErrorBox message={error ?? 'Erro'} onRetry={reload} /></>;
  const set = <K extends keyof ProfileForm>(k: K, v: ProfileForm[K]) => setF({ ...f, [k]: v });

  const save = async () => {
    setSaving(true);
    try { await api.put('/profile', f); toast.success('Perfil salvo'); reload(); }
    catch (e) { toast.error((e as Error).message); } finally { setSaving(false); }
  };
  const saveAccount = async () => {
    try { const r = await api.patch<{ user: typeof user }>('/auth/me', acct); if (r.user) setUser({ ...r.user } as NonNullable<typeof user>); toast.success('Conta atualizada'); }
    catch (e) { toast.error((e as Error).message); }
  };
  const extract = async () => {
    if (!file) return;
    setExtracting(true);
    try {
      const fd = new FormData(); fd.append('consent', 'true'); fd.append('file', file);
      const r = await api.post<{ preview: Preview }>('/resumes/upload', fd);
      setPreview(r.preview);
    } catch (e) { toast.error((e as Error).message); } finally { setExtracting(false); }
  };
  const applyPreview = () => {
    if (!preview) return;
    setF({
      ...f,
      summary: f.summary || preview.summary || '',
      experiences: uniq(f.experiences, preview.experiences ?? [], (x) => `${x.company}|${x.role}`.toLowerCase()),
      education: uniq(f.education, preview.education ?? [], (x) => `${x.institution}|${x.course}`.toLowerCase()),
      projects: uniq(f.projects, preview.projects ?? [], (x) => x.name.toLowerCase()),
      skills: uniq(f.skills, preview.skills ?? [], (x) => x.name.toLowerCase()),
      languages: uniq(f.languages, preview.languages ?? [], (x) => x.name.toLowerCase()),
      certifications: uniq(f.certifications, preview.certifications ?? [], (x) => x.name.toLowerCase()),
    });
    setPreview(null);
    toast.success('Dados aplicados ao formulário. Revise e clique em Salvar perfil.');
  };

  return (
    <>
      <PageHeader title="Meu perfil profissional" subtitle="A IA usa SOMENTE o que está aqui. Seja preciso em cada habilidade." actions={<button className="btn primary" onClick={save} disabled={saving}><Save size={14} /> {saving ? 'Salvando…' : 'Salvar perfil'}</button>} />
      <div className="stack">
        <Section title="Conta">
          <div className="form-grid">
            <Field label="Nome"><input value={acct.name} onChange={(e) => setAcct({ ...acct, name: e.target.value })} /></Field>
            <Field label="E-mail"><input type="email" value={acct.email} onChange={(e) => setAcct({ ...acct, email: e.target.value })} /></Field>
          </div>
          <button className="btn sm" style={{ marginTop: 10 }} onClick={saveAccount}>Atualizar conta</button>
        </Section>

        <Section title="Importar currículo (PDF) com IA" hint="O texto do PDF será enviado ao Gemini somente com a sua autorização. Você revisa tudo antes de salvar.">
          <div className="row">
            <input type="file" accept="application/pdf" style={{ width: 'auto' }} onChange={(e: ChangeEvent<HTMLInputElement>) => { setFile(e.target.files?.[0] ?? null); setPreview(null); }} />
            <label className="check"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /> Autorizo enviar o conteúdo deste currículo à IA</label>
            <button className="btn" disabled={!file || !consent || extracting} onClick={extract}><FileUp size={14} /> {extracting ? 'Extraindo…' : 'Extrair dados'}</button>
          </div>
          {preview && (
            <div className="infobox" style={{ marginTop: 12 }}>
              <strong>Prévia da extração</strong> — {preview.experiences?.length ?? 0} experiências, {preview.education?.length ?? 0} formações, {preview.projects?.length ?? 0} projetos, {preview.skills?.length ?? 0} habilidades, {preview.languages?.length ?? 0} idiomas, {preview.certifications?.length ?? 0} certificações.
              <p className="muted">Os itens serão ADICIONADOS ao formulário abaixo (sem apagar o que você já tem) e as habilidades entram como “declaradas”. Nada é salvo até você clicar em Salvar perfil.</p>
              <div className="row"><button className="btn primary sm" onClick={applyPreview}>Aplicar ao formulário</button><button className="btn sm" onClick={() => setPreview(null)}>Descartar</button></div>
            </div>
          )}
        </Section>

        <Section title="Resumo e objetivos">
          <div className="form-grid">
            <div className="full"><Field label="Resumo profissional"><textarea value={f.summary} onChange={(e) => set('summary', e.target.value)} /></Field></div>
            <Field label="Cargos desejados"><TagInput value={f.desiredRoles} onChange={(v) => set('desiredRoles', v)} /></Field>
            <Field label="Tecnologias desejadas"><TagInput value={f.desiredTechs} onChange={(v) => set('desiredTechs', v)} /></Field>
            <Field label="Localizações desejadas"><TagInput value={f.locations} onChange={(v) => set('locations', v)} /></Field>
            <Field label="Tipo de contratação"><TagInput value={f.contractTypes} onChange={(v) => set('contractTypes', v)} placeholder="CLT, PJ…" /></Field>
            <Field label="Pretensão mínima (R$)"><input type="number" min={0} value={f.salaryMin ?? ''} onChange={(e) => set('salaryMin', num(e.target.value))} /></Field>
            <Field label="Pretensão máxima (R$)"><input type="number" min={0} value={f.salaryMax ?? ''} onChange={(e) => set('salaryMax', num(e.target.value))} /></Field>
            <div className="full"><span className="muted">Modalidade de trabalho</span><div className="row">{(Object.keys(MODE_LABEL) as WorkMode[]).map((m) => (
              <label className="check" key={m}><input type="checkbox" checked={f.workModes.includes(m)} onChange={(e) => set('workModes', e.target.checked ? [...f.workModes, m] : f.workModes.filter((x) => x !== m))} /> {MODE_LABEL[m]}</label>
            ))}</div></div>
          </div>
        </Section>

        <Section title="Habilidades" hint="Comprovada = usou em experiência/projeto real · Praticada = estudou e praticou · Declarada = só conhece o básico. A IA diferencia esses níveis.">
          <ListEditor items={f.skills} onChange={(v) => set('skills', v)} addLabel="Adicionar habilidade" newItem={() => ({ name: '', kind: 'technical' as const, level: 'declared' as const, evidence: '' })}
            render={(s, up) => (<>
              <Field label="Nome"><input value={s.name} onChange={(e) => up({ name: e.target.value })} /></Field>
              <Field label="Tipo"><select value={s.kind} onChange={(e) => up({ kind: e.target.value as 'technical' | 'soft' })}><option value="technical">Técnica</option><option value="soft">Comportamental</option></select></Field>
              <Field label="Nível de evidência"><select value={s.level} onChange={(e) => up({ level: e.target.value as 'declared' | 'practiced' | 'proven' })}>{Object.entries(SKILL_LEVEL_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
              <Field label="Evidência (opcional)"><input value={s.evidence ?? ''} onChange={(e) => up({ evidence: e.target.value })} placeholder="projeto, curso…" /></Field>
            </>)} />
        </Section>

        <Section title="Experiência profissional">
          <ListEditor items={f.experiences} onChange={(v) => set('experiences', v)} addLabel="Adicionar experiência" newItem={() => ({ company: '', role: '', startDate: null, endDate: null, description: '' })}
            render={(x, up) => (<>
              <Field label="Empresa"><input value={x.company} onChange={(e) => up({ company: e.target.value })} /></Field>
              <Field label="Cargo"><input value={x.role} onChange={(e) => up({ role: e.target.value })} /></Field>
              <Field label="Início"><input type="date" value={x.startDate ?? ''} onChange={(e) => up({ startDate: e.target.value || null })} /></Field>
              <Field label="Fim (vazio = atual)"><input type="date" value={x.endDate ?? ''} onChange={(e) => up({ endDate: e.target.value || null })} /></Field>
              <div className="full"><Field label="Descrição"><textarea value={x.description} onChange={(e) => up({ description: e.target.value })} /></Field></div>
            </>)} />
        </Section>

        <Section title="Formação acadêmica">
          <ListEditor items={f.education} onChange={(v) => set('education', v)} addLabel="Adicionar formação" newItem={() => ({ institution: '', course: '', status: '', endDate: null })}
            render={(x, up) => (<>
              <Field label="Instituição"><input value={x.institution} onChange={(e) => up({ institution: e.target.value })} /></Field>
              <Field label="Curso"><input value={x.course} onChange={(e) => up({ course: e.target.value })} /></Field>
              <Field label="Situação"><input value={x.status ?? ''} onChange={(e) => up({ status: e.target.value })} placeholder="Concluído, cursando…" /></Field>
              <Field label="Conclusão"><input type="date" value={x.endDate ?? ''} onChange={(e) => up({ endDate: e.target.value || null })} /></Field>
            </>)} />
        </Section>

        <Section title="Projetos">
          <ListEditor items={f.projects} onChange={(v) => set('projects', v)} addLabel="Adicionar projeto" newItem={() => ({ name: '', description: '', techs: [] as string[], url: '' })}
            render={(x, up) => (<>
              <Field label="Nome"><input value={x.name} onChange={(e) => up({ name: e.target.value })} /></Field>
              <Field label="Link"><input value={x.url ?? ''} onChange={(e) => up({ url: e.target.value })} /></Field>
              <div className="full"><Field label="Descrição"><textarea value={x.description} onChange={(e) => up({ description: e.target.value })} /></Field></div>
              <div className="full"><Field label="Tecnologias usadas"><TagInput value={x.techs} onChange={(v) => up({ techs: v })} /></Field></div>
            </>)} />
        </Section>

        <div className="grid cols-2" style={{ margin: 0 }}>
          <Section title="Idiomas">
            <ListEditor items={f.languages} onChange={(v) => set('languages', v)} addLabel="Adicionar idioma" newItem={() => ({ name: '', level: '' })}
              render={(x, up) => (<><Field label="Idioma"><input value={x.name} onChange={(e) => up({ name: e.target.value })} /></Field><Field label="Nível"><input value={x.level ?? ''} onChange={(e) => up({ level: e.target.value })} /></Field></>)} />
          </Section>
          <Section title="Certificações">
            <ListEditor items={f.certifications} onChange={(v) => set('certifications', v)} addLabel="Adicionar certificação" newItem={() => ({ name: '', issuer: '', year: null as number | null })}
              render={(x, up) => (<><Field label="Nome"><input value={x.name} onChange={(e) => up({ name: e.target.value })} /></Field><Field label="Emissor"><input value={x.issuer ?? ''} onChange={(e) => up({ issuer: e.target.value })} /></Field><Field label="Ano"><input type="number" value={x.year ?? ''} onChange={(e) => up({ year: num(e.target.value) })} /></Field></>)} />
          </Section>
        </div>
        <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn primary" onClick={save} disabled={saving}><Save size={14} /> {saving ? 'Salvando…' : 'Salvar perfil'}</button></div>
      </div>
    </>
  );
}
