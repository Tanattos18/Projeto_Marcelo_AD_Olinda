import type { Perfil } from '@refrigeracao/shared';

const brlFmt = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export const brl = (v: string | number) => brlFmt.format(Number(v));
export const num = (v: string | number) => Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 3 });
export const dataBR = (v?: string | null) => (v ? new Date(v).toLocaleDateString('pt-BR', { timeZone: 'UTC' }) : '—');

/** Mesmas regras de escrita da API, só para esconder botões que dariam 403. */
export const PODE = {
  clientes: ['admin', 'gestor', 'atendente'],
  servicos: ['admin', 'gestor'],
  pecas: ['admin', 'gestor', 'estoque'],
  tecnicos: ['admin', 'gestor'],
  chamados: ['admin', 'gestor', 'atendente'],
  cancelarOs: ['admin', 'gestor'],
  checklists: ['admin', 'gestor'],
  financeiro: ['admin', 'gestor', 'financeiro'],
} satisfies Record<string, Perfil[]>;

export const pode = (perfil: Perfil, recurso: keyof typeof PODE) => (PODE[recurso] as Perfil[]).includes(perfil);

export const STATUS_CHAMADO: Record<string, string> = {
  aberto: 'Aberto',
  em_triagem: 'Em triagem',
  em_atendimento: 'Em atendimento',
  concluido: 'Concluído',
  cancelado: 'Cancelado',
};
export const PRIORIDADE: Record<string, string> = { baixa: 'Baixa', media: 'Média', alta: 'Alta', urgente: 'Urgente' };
export const ORIGEM: Record<string, string> = {
  interno: 'Interno',
  telefone: 'Telefone',
  whatsapp: 'WhatsApp',
  email: 'E-mail',
  portal: 'Portal do cliente',
};
export const dataHoraBR = (v?: string | null) =>
  v ? new Date(v).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' }) : '—';

export const STATUS_ORCAMENTO: Record<string, string> = {
  rascunho: 'Rascunho',
  enviado: 'Enviado',
  aprovado: 'Aprovado',
  reprovado: 'Reprovado',
};
/** Data (AAAA-MM-DD) daqui a N dias, no fuso de Goiânia. */
export const diasAFrente = (n: number) =>
  new Date(Date.now() + n * 86_400_000).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });

export const STATUS_OS: Record<string, string> = {
  aberta: 'Aberta',
  agendada: 'Agendada',
  em_execucao: 'Em execução',
  finalizada: 'Finalizada',
  cancelada: 'Cancelada',
};
export const horaBR = (v: string) =>
  new Date(v).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
/** "2026-12-10T09:00" (input datetime-local, horário de Goiânia) → ISO com fuso. */
export const localParaIso = (v: string) => `${v}:00-03:00`;
/** ISO → valor de input datetime-local em Goiânia. */
export const isoParaLocal = (v?: string | null) =>
  v ? new Date(new Date(v).getTime() - 3 * 3_600_000).toISOString().slice(0, 16) : '';

export const FORMAS: Record<string, string> = {
  pix: 'Pix',
  dinheiro: 'Dinheiro',
  cartao_credito: 'Cartão de crédito',
  cartao_debito: 'Cartão de débito',
  boleto: 'Boleto',
  transferencia: 'Transferência',
};
