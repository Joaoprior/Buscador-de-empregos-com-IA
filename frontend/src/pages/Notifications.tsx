import { Bell, CheckCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import EmptyState from '../components/EmptyState';
import PageHeader from '../components/PageHeader';
import { ErrorBox, SkeletonCards } from '../components/ui';
import { useAsync } from '../hooks/useAsync';
import { api } from '../lib/api';
import type { AppNotification } from '../types';
import { formatDateTime } from '../utils/labels';

export default function Notifications() {
  const { data, loading, error, reload } = useAsync(() => api.get<{ unread: number; items: AppNotification[] }>('/notifications'), []);
  const readAll = async () => { await api.post('/notifications/read-all'); reload(); };
  const read = async (id: number) => { await api.post(`/notifications/${id}/read`); reload(); };
  const TG: Record<string, string> = { none: '', pending: 'Telegram: pendente', sent: 'Telegram: enviado', failed: 'Telegram: falhou' };

  return (
    <>
      <PageHeader title="Notificações" actions={<button className="btn" onClick={readAll} disabled={!data?.unread}><CheckCheck size={14} /> Marcar todas como lidas</button>} />
      {error && <ErrorBox message={error} onRetry={reload} />}
      {loading && !data && <SkeletonCards n={3} />}
      {data && !data.items.length && <EmptyState icon={Bell} title="Sem notificações" description="Alertas de vagas, lembretes e relatórios aparecem aqui." />}
      {data?.items.map((n) => (
        <div className="card" key={n.id} style={{ marginBottom: 12, opacity: n.read ? 0.65 : 1 }}>
          <div className="row between"><strong>{n.title}</strong><span className="muted">{formatDateTime(n.createdAt)}</span></div>
          <p className="pre">{n.body}</p>
          <div className="row">
            {n.jobId && <Link className="btn sm" to={`/vagas/${n.jobId}`}>Ver vaga</Link>}
            {!n.read && <button className="btn sm" onClick={() => read(n.id)}>Marcar como lida</button>}
            {TG[n.telegramStatus] && <span className="muted">{TG[n.telegramStatus]}</span>}
          </div>
        </div>
      ))}
    </>
  );
}
