import { Navigate, Outlet } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import { Skeleton } from '../components/ui';
import { useAuth } from '../context/AuthContext';

export default function AppLayout() {
  const { user, loading } = useAuth();
  if (loading) return <div style={{ padding: 40 }}><Skeleton h={24} w={240} /></div>;
  if (!user) return <Navigate to="/login" replace />;
  return (
    <div className="app">
      <Sidebar />
      <main className="main"><Outlet /></main>
    </div>
  );
}
