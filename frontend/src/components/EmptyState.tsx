import type { LucideIcon } from 'lucide-react';

interface Props { icon: LucideIcon; title: string; description: string }

export default function EmptyState({ icon: Icon, title, description }: Props) {
  return (
    <div className="empty">
      <Icon size={32} />
      <h2>{title}</h2>
      <p>{description}</p>
    </div>
  );
}
