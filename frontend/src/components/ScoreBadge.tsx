export default function ScoreBadge({ score }: { score: number | null }) {
  if (score === null || score === undefined) return <span className="score none" title="Ainda não analisada">—</span>;
  const level = score >= 80 ? 'high' : score >= 60 ? 'mid' : 'low';
  return <span className={`score ${level}`}>{score}%</span>;
}
