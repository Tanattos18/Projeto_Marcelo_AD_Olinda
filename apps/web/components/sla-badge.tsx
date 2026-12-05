import { Badge } from './ui';

/** SLA do chamado: alerta a partir de 80% do prazo (RN-REF-005). */
export function SlaBadge({ sla, vence }: { sla: 'ok' | 'alerta' | 'estourado' | null; vence: string }) {
  if (!sla) return null;
  const quando = new Date(vence).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' });
  if (sla === 'estourado') return <Badge tom="inativo">SLA estourado · {quando}</Badge>;
  if (sla === 'alerta') return <Badge tom="alerta">SLA vencendo · {quando}</Badge>;
  return <Badge>vence {quando}</Badge>;
}
