import { KeyboardEvent, ReactNode, useEffect, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';

export function Skeleton({ h = 16, w = '100%' }: { h?: number; w?: number | string }) {
  return <div className="skeleton" style={{ height: h, width: w }} />;
}
export const SkeletonCards = ({ n = 3 }: { n?: number }) => (
  <div className="grid" style={{ gap: 12 }}>{Array.from({ length: n }, (_, i) => <div className="card" key={i}><Skeleton h={18} w="40%" /><div style={{ height: 8 }} /><Skeleton h={12} /><div style={{ height: 6 }} /><Skeleton h={12} w="70%" /></div>)}</div>
);

export const ErrorBox = ({ message, onRetry }: { message: string; onRetry?: () => void }) => (
  <div className="errorbox">{message}{onRetry && <button className="btn sm" onClick={onRetry}>Tentar de novo</button>}</div>
);

export function Chips({ items, tone }: { items: string[]; tone?: 'ok' | 'warn' | 'bad' }) {
  if (!items.length) return <span className="muted">—</span>;
  return <div className="tags">{items.map((t) => <span key={t} className={`chip ${tone ?? ''}`}>{t}</span>)}</div>;
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;
}

export function TagInput({ value, onChange, placeholder }: { value: string[]; onChange: (v: string[]) => void; placeholder?: string }) {
  const [draft, setDraft] = useState('');
  const add = () => {
    const parts = draft.split(',').map((s) => s.trim()).filter(Boolean);
    if (parts.length) onChange([...new Set([...value, ...parts])]);
    setDraft('');
  };
  return (
    <div className="taginput">
      {value.map((t) => (
        <span className="chip" key={t}>{t}<button type="button" aria-label={`Remover ${t}`} onClick={() => onChange(value.filter((x) => x !== t))}><X size={12} /></button></span>
      ))}
      <input value={draft} placeholder={placeholder ?? 'Digite e tecle Enter'} onChange={(e) => setDraft(e.target.value)} onBlur={add}
        onKeyDown={(e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(); } }} />
    </div>
  );
}

function useEsc(onClose: () => void) {
  useEffect(() => {
    const h = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEsc(onClose);
  return (
    <div className="overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal" role="dialog" aria-label={title}>
        <div className="modal-head"><h2>{title}</h2><button className="btn ghost sm" onClick={onClose} aria-label="Fechar"><X size={16} /></button></div>
        {children}
      </div>
    </div>
  );
}

export function Drawer({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEsc(onClose);
  return (
    <div className="overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <aside className="drawer" role="dialog" aria-label={title}>
        <div className="modal-head"><h2>{title}</h2><button className="btn ghost sm" onClick={onClose} aria-label="Fechar"><X size={16} /></button></div>
        {children}
      </aside>
    </div>
  );
}

export function ListEditor<T>({ items, onChange, newItem, addLabel, render }: {
  items: T[]; onChange: (x: T[]) => void; newItem: () => T; addLabel: string;
  render: (item: T, set: (patch: Partial<T>) => void) => ReactNode;
}) {
  return (
    <div className="list-editor">
      {items.map((it, i) => (
        <div className="list-row" key={i}>
          <div className="form-grid">{render(it, (patch) => onChange(items.map((x, j) => (j === i ? { ...x, ...patch } : x))))}</div>
          <button type="button" className="btn ghost sm danger-text" onClick={() => onChange(items.filter((_, j) => j !== i))} aria-label="Remover"><Trash2 size={15} /></button>
        </div>
      ))}
      <button type="button" className="btn sm" onClick={() => onChange([...items, newItem()])}><Plus size={14} /> {addLabel}</button>
    </div>
  );
}

export const Progress = ({ value }: { value: number }) => <div className="progress"><div style={{ width: `${value}%` }} /></div>;
