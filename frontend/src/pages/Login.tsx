import { FormEvent, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Field } from '../components/ui';

export default function Login() {
  const { user, loading, login, register } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!loading && user) return <Navigate to="/" replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      if (mode === 'login') await login(email, password);
      else await register(name, email, password);
    } catch (err) {
      setError((err as Error).message);
    } finally { setBusy(false); }
  };

  return (
    <div className="login-wrap">
      <div className="card login-card">
        <span className="brand-mark"><Sparkles size={16} /></span>
        <h1>{mode === 'login' ? 'Entrar' : 'Criar conta'}</h1>
        <p className="muted">AI Job Hunter — sua busca de emprego com IA</p>
        <form onSubmit={submit}>
          {mode === 'register' && <Field label="Nome"><input value={name} onChange={(e) => setName(e.target.value)} required minLength={2} autoComplete="name" /></Field>}
          <Field label="E-mail"><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" /></Field>
          <Field label="Senha" hint={mode === 'register' ? 'Mínimo de 8 caracteres' : undefined}>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={mode === 'register' ? 8 : 1} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
          </Field>
          {error && <div className="errorbox" style={{ margin: 0 }}>{error}</div>}
          <button className="btn primary" disabled={busy}>{busy ? 'Aguarde…' : mode === 'login' ? 'Entrar' : 'Cadastrar'}</button>
        </form>
        <p className="muted" style={{ marginTop: 14 }}>
          {mode === 'login' ? 'Ainda não tem conta? ' : 'Já tem conta? '}
          <a href="#" style={{ color: 'var(--accent)' }} onClick={(e) => { e.preventDefault(); setMode(mode === 'login' ? 'register' : 'login'); setError(''); }}>
            {mode === 'login' ? 'Cadastre-se' : 'Entrar'}
          </a>
        </p>
        <p className="muted">Conta demo (após <code>npm run db:seed</code>): demo@aijobhunter.dev / Demo@12345</p>
      </div>
    </div>
  );
}
