import type { Prioridade, StatusChamado } from '@prisma/client';

export type SlaConfig = Record<Prioridade, number>;
export const SLA_PADRAO: SlaConfig = { baixa: 72, media: 48, alta: 24, urgente: 4 };

export const venceEm = (inicio: Date, horas: number) => new Date(inicio.getTime() + horas * 3_600_000);

/**
 * Situação do SLA (RN-REF-005): alerta a partir de 80% do prazo, estourado ao passar de 100%.
 * Chamado encerrado não tem situação.
 */
export function situacaoSla(
  c: { criadoEm: Date; slaVenceEm: Date; status: StatusChamado },
  agora = new Date(),
): 'ok' | 'alerta' | 'estourado' | null {
  if (c.status === 'concluido' || c.status === 'cancelado') return null;
  const total = c.slaVenceEm.getTime() - c.criadoEm.getTime();
  const decorrido = (agora.getTime() - c.criadoEm.getTime()) / total;
  return decorrido >= 1 ? 'estourado' : decorrido >= 0.8 ? 'alerta' : 'ok';
}

/** Transições de status permitidas na triagem. Cancelar tem rota própria (exige motivo). */
export const TRANSICOES: Record<StatusChamado, StatusChamado[]> = {
  aberto: ['em_triagem', 'em_atendimento'],
  em_triagem: ['em_atendimento', 'aberto'],
  em_atendimento: ['concluido', 'em_triagem'],
  concluido: [],
  cancelado: [],
};
