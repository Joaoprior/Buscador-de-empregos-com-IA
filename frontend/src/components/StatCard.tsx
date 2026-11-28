import type { LucideIcon } from 'lucide-react';

interface Props { label: string; value: string | number; hint?: string; icon: LucideIcon }

export default function StatCard({ label, value, hint, icon: Icon }: Props) {
  return (
    <div className="card">
      <div className="stat-label"><Icon size={14} /> {label}</div>
      <div className="stat-value">{value}</div>
      {hint && <div className="stat-hint">{hint}</div>}
    </div>
  );
}
