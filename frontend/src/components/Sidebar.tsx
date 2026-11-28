import { useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { Bell, GraduationCap, KanbanSquare, LayoutDashboard, LogOut, MessageSquareText, Search, Settings2, Sparkles, UserRound } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';

const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/vagas', label: 'Buscar vagas', icon: Search },
  { to: '/candidaturas', label: 'Candidaturas', icon: KanbanSquare },
  { to: '/entrevistas', label: 'Entrevistas', icon: MessageSquareText },
  { to: '/estudos', label: 'Plano de estudos', icon: GraduationCap },
  { to: '/perfil', label: 'Meu perfil', icon: UserRound },
  { to: '/automacoes', label: 'Automações', icon: Settings2 },
  { to: '/notificacoes', label: 'Notificações', icon: Bell },
];

export default function Sidebar() {
  const { user, logout } = useAuth();
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    const load = () => api.get<{ unread: number }>('/notifications').then((r) => setUnread(r.unread)).catch(() => {});
    load();
    const t = setInterval(load, 60000);
    return () => clearInterval(t);
  }, []);

  return (
    <aside className="sidebar">
      <div className="brand"><span className="brand-mark"><Sparkles size={16} /></span>AI Job Hunter</div>
      <nav className="nav" aria-label="Principal">
        {NAV.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => (isActive ? 'active' : '')}>
            <Icon size={17} /> {label}
            {to === '/notificacoes' && unread > 0 && <span className="badge">{unread}</span>}
          </NavLink>
        ))}
      </nav>
      <div className="user-box">
        <div><strong>{user?.name}</strong><div className="muted">{user?.email}</div></div>
        <button className="btn ghost sm" onClick={logout} title="Sair" aria-label="Sair"><LogOut size={15} /></button>
      </div>
    </aside>
  );
}
