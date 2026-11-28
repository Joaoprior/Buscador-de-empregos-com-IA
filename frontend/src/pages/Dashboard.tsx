import { AlertTriangle, BookmarkCheck, CalendarCheck, Percent, Search, Send, Sparkles, ThumbsUp, Workflow } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import PageHeader from '../components/PageHeader';
import ScoreBadge from '../components/ScoreBadge';
import StatCard from '../components/StatCard';
import { ErrorBox, Skeleton } from '../components/ui';
import { useAsync } from '../hooks/useAsync';
import { api } from '../lib/api';
import type { AppStatus, DashboardData, Job } from '../types';
import { formatDate, formatDateTime, MODE_LABEL, STATUS_LABEL } from '../utils/labels';

const COLORS = ['#6d8dff', '#3ecf8e', '#f5b94a', '#f06a6a', '#a78bfa', '#38bdf8', '#94a3b8', '#fb923c', '#e879f9'];
const tip = { background: '#19233d', border: '1px solid #243252', borderRadius: 8, color: '#e6ebf5' };
const NoData = ({ text }: { text: string }) => <div className="muted" style={{ padding: '40px 0', textAlign: 'center' }}>{text}</div>;

function JobRow({ j }: { j: Job }) {
  return (
    <div className="job-row">
      <div>
        <Link to={`/vagas/${j.id}`} className="job-title">{j.title}</Link>
        <div className="job-meta">{j.company}{j.workMode ? ` · ${MODE_LABEL[j.workMode]}` : ''}{j.postedAt ? ` · ${formatDate(j.postedAt)}` : ''}</div>
      </div>
      <ScoreBadge score={j.matchScore} />
    </div>
  );
}

export default function Dashboard() {
  const { data, loading, error, reload } = useAsync(() => api.get<DashboardData>('/dashboard'), []);

  if (loading && !data) {
    return (<><PageHeader title="Dashboard" /><div className="grid stats">{Array.from({ length: 8 }, (_, i) => <div className="card" key={i}><Skeleton h={50} /></div>)}</div></>);
  }
  if (error || !data) return (<><PageHeader title="Dashboard" /><ErrorBox message={error ?? 'Erro ao carregar'} onRetry={reload} /></>);

  const { stats: s, charts, automation } = data;
  const byStatus = charts.applicationsByStatus.map((x) => ({ name: STATUS_LABEL[x.status as AppStatus] ?? x.status, value: x.total }));
  const timeline = charts.applicationsTimeline.map((x) => ({ dia: formatDate(x.date).slice(0, 5), total: x.total }));

  return (
    <>
      <PageHeader title="Dashboard" subtitle="Visão geral da sua busca por emprego" actions={<Link className="btn primary" to="/vagas"><Search size={14} /> Buscar vagas</Link>} />

      {s.totalJobs === 0 && <div className="infobox">Ainda não há vagas no sistema. Vá em <Link to="/vagas" style={{ color: 'var(--accent)' }}>Buscar vagas</Link> e clique em “Buscar nas fontes”.</div>}

      <section className="grid stats">
        <StatCard icon={Search} label="Vagas encontradas" value={s.totalJobs} />
        <StatCard icon={Sparkles} label="Vagas novas (7 dias)" value={s.newJobs} />
        <StatCard icon={BookmarkCheck} label="Vagas salvas" value={s.savedJobs} />
        <StatCard icon={ThumbsUp} label="Recomendadas (≥70%)" value={s.recommended} />
        <StatCard icon={Send} label="Candidaturas" value={s.applicationsSent} />
        <StatCard icon={CalendarCheck} label="Entrevistas" value={s.interviews} />
        <StatCard icon={Workflow} label="Em andamento" value={s.inProgress} />
        <StatCard icon={Percent} label="Taxa de retorno" value={`${s.returnRate}%`} />
      </section>

      <section className="grid cols-2">
        <div className="card">
          <h2>Candidaturas (últimos 30 dias)</h2>
          {timeline.length ? (
            <ResponsiveContainer width="100%" height={240}>
              <LineChart data={timeline}>
                <CartesianGrid stroke="#243252" strokeDasharray="3 3" />
                <XAxis dataKey="dia" stroke="#8b97b3" fontSize={12} /><YAxis allowDecimals={false} stroke="#8b97b3" fontSize={12} />
                <Tooltip contentStyle={tip} /><Line type="monotone" dataKey="total" name="Candidaturas" stroke="#6d8dff" strokeWidth={2} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          ) : <NoData text="Nenhuma candidatura enviada no período." />}
        </div>
        <div className="card">
          <h2>Candidaturas por status</h2>
          {byStatus.length ? (
            <ResponsiveContainer width="100%" height={240}>
              <PieChart>
                <Pie data={byStatus} dataKey="value" nameKey="name" innerRadius={48} outerRadius={78} paddingAngle={2}>
                  {byStatus.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                </Pie>
                <Tooltip contentStyle={tip} /><Legend wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          ) : <NoData text="Crie candidaturas para ver o gráfico." />}
        </div>
      </section>

      <section className="grid cols-3">
        <div className="card">
          <h2>Vagas por tecnologia</h2>
          {charts.jobsByTech.length ? (
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={charts.jobsByTech} layout="vertical" margin={{ left: 12 }}>
                <XAxis type="number" allowDecimals={false} stroke="#8b97b3" fontSize={12} />
                <YAxis type="category" dataKey="tech" stroke="#8b97b3" fontSize={12} width={84} />
                <Tooltip contentStyle={tip} cursor={{ fill: 'rgba(109,141,255,.08)' }} />
                <Bar dataKey="total" name="Vagas" fill="#6d8dff" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : <NoData text="Sem vagas ainda." />}
        </div>
        <div className="card">
          <h2>Melhores oportunidades (IA)</h2>
          {data.bestJobs.length ? data.bestJobs.map((j) => <JobRow key={j.id} j={j} />) : <NoData text="Analise vagas com IA para ver as melhores." />}
        </div>
        <div className="card">
          <h2>Alertas e lembretes</h2>
          {data.alerts.length ? data.alerts.map((a, i) => (
            <div className="alert-item" key={i}><AlertTriangle size={15} /><span>{a.jobId ? <Link to={`/vagas/${a.jobId}`}>{a.text}</Link> : a.text}</span></div>
          )) : <NoData text="Nada pendente 🎉" />}
        </div>
      </section>

      <section className="grid cols-2">
        <div className="card">
          <h2>Últimas vagas encontradas</h2>
          {data.recentJobs.length ? data.recentJobs.map((j) => <JobRow key={j.id} j={j} />) : <NoData text="Sem vagas." />}
        </div>
        <div className="stack">
          <div className="card">
            <h2>Última automação</h2>
            {automation ? (
              <>
                <div className="row"><span className={`chip ${automation.status === 'success' ? 'ok' : automation.status === 'error' ? 'bad' : 'warn'}`}>{automation.status}</span><span className="muted">{formatDateTime(automation.startedAt)} · {automation.trigger === 'manual' ? 'manual' : 'agendada'}</span></div>
                <p>{automation.found} encontradas · {automation.new} novas · {automation.analyzed} analisadas · {automation.notified} notificações</p>
                {automation.errors.length > 0 && <p className="muted">{automation.errors[0]}</p>}
              </>
            ) : <NoData text="Nenhuma execução ainda. Configure em Automações." />}
          </div>
          <div className="card">
            <h2>Atividade recente</h2>
            {data.recentActivity.length ? data.recentActivity.map((a, i) => (
              <div className="job-row" key={i}>
                <div><div className="job-title">{a.jobTitle}</div><div className="job-meta">{a.company} · {a.from ? `${STATUS_LABEL[a.from as AppStatus] ?? a.from} → ` : ''}{STATUS_LABEL[a.to as AppStatus] ?? a.to}</div></div>
                <span className="muted">{formatDate(a.at)}</span>
              </div>
            )) : <NoData text="Sem atividade." />}
          </div>
        </div>
      </section>
    </>
  );
}
