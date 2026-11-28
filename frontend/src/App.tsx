import { Route, Routes } from 'react-router-dom';
import AppLayout from './layouts/AppLayout';
import Applications from './pages/Applications';
import Automation from './pages/Automation';
import Dashboard from './pages/Dashboard';
import Interviews from './pages/Interviews';
import JobDetail from './pages/JobDetail';
import Jobs from './pages/Jobs';
import Login from './pages/Login';
import Notifications from './pages/Notifications';
import Profile from './pages/Profile';
import StudyPlans from './pages/StudyPlans';

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<AppLayout />}>
        <Route index element={<Dashboard />} />
        <Route path="vagas" element={<Jobs />} />
        <Route path="vagas/:id" element={<JobDetail />} />
        <Route path="candidaturas" element={<Applications />} />
        <Route path="entrevistas" element={<Interviews />} />
        <Route path="estudos" element={<StudyPlans />} />
        <Route path="perfil" element={<Profile />} />
        <Route path="automacoes" element={<Automation />} />
        <Route path="notificacoes" element={<Notifications />} />
        <Route path="*" element={<div className="empty"><h2>Página não encontrada</h2></div>} />
      </Route>
    </Routes>
  );
}
