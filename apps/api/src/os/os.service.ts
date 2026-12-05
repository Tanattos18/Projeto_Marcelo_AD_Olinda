import { HttpStatus, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { Perfil } from '@refrigeracao/shared';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AppError } from '../common/app-error';
import { proximoNumero } from '../common/sequencia';
import { calcularItens, ItemEntrada } from '../orcamentos/orcamentos.service';

export const DURACAO_PADRAO_MIN = 120;
const erro = (status: HttpStatus, code: string, msg: string) => new AppError(status, code, msg);
const ENCERRADAS = ['finalizada', 'cancelada'];

/** Técnico só enxerga as próprias OS (escopo do RBAC). */
export const escopoOs = (u: { sub: string; perfil: Perfil }): Prisma.OsWhereInput =>
  u.perfil === 'tecnico' ? { tecnico: { usuarioId: u.sub } } : {};

@Injectable()
export class OsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** Cria a OS e põe o chamado em atendimento (registrado no histórico). */
  private async criarBase(
    tx: Prisma.TransactionClient,
    d: { chamadoId: string; orcamentoId?: string; desconto?: Prisma.Decimal; servicos: object[]; pecas: object[] },
    autorId: string,
  ) {
    const chamado = await tx.chamado.findUniqueOrThrow({ where: { id: d.chamadoId } });
    if (chamado.status === 'concluido' || chamado.status === 'cancelado') {
      throw erro(HttpStatus.CONFLICT, 'CHAMADO_ENCERRADO', 'Chamado encerrado não pode gerar OS.');
    }
    const os = await tx.os.create({
      data: {
        numero: await proximoNumero(tx, 'OS'),
        chamadoId: d.chamadoId,
        orcamentoId: d.orcamentoId,
        desconto: d.desconto ?? 0,
        criadoPor: autorId,
        alteradoPor: autorId,
        itensServico: { create: d.servicos as Prisma.OsItemServicoCreateWithoutOsInput[] },
        itensPeca: { create: d.pecas as Prisma.OsItemPecaCreateWithoutOsInput[] },
      },
    });
    if (chamado.status !== 'em_atendimento') {
      await tx.chamado.update({ where: { id: chamado.id }, data: { status: 'em_atendimento', alteradoPor: autorId } });
      await tx.chamadoHistorico.create({
        data: { chamadoId: chamado.id, statusDe: chamado.status, statusPara: 'em_atendimento', observacao: `OS ${os.numero} gerada`, usuarioId: autorId },
      });
    }
    await this.audit.log({ entidade: 'os', entidadeId: os.id, acao: 'criado', dadosDepois: os }, tx);
    return os;
  }

  /** RN-REF-004: orçamento aprovado gera OS com os mesmos itens e desconto. */
  async gerarDeOrcamento(tx: Prisma.TransactionClient, orcamentoId: string, autorId: string) {
    const o = await tx.orcamento.findUniqueOrThrow({ where: { id: orcamentoId }, include: { itens: true } });
    const copia = (i: (typeof o.itens)[number]) => ({ descricao: i.descricao, qtd: i.qtd, precoUnit: i.precoUnit, total: i.total });
    return this.criarBase(
      tx,
      {
        chamadoId: o.chamadoId,
        orcamentoId: o.id,
        desconto: o.desconto,
        servicos: o.itens.filter((i) => i.tipo === 'servico').map((i) => ({ ...copia(i), servico: { connect: { id: i.servicoId! } } })),
        pecas: o.itens.filter((i) => i.tipo === 'peca').map((i) => ({ ...copia(i), peca: { connect: { id: i.pecaId! } } })),
      },
      autorId,
    );
  }

  /** OS direto do chamado (RF-REF-013), sem orçamento. */
  async criarDireta(chamadoId: string, itens: ItemEntrada[], autorId: string) {
    return this.prisma.$transaction(async (tx) => {
      const { servicos, pecas } = await this.itensParaOs(tx, itens);
      return this.criarBase(tx, { chamadoId, servicos, pecas }, autorId);
    });
  }

  /** Substitui itens e desconto (só antes de finalizar). Itens de OS vinda de orçamento também podem mudar em campo. */
  async alterarItens(id: string, itens: ItemEntrada[], desconto: number, autorId: string) {
    return this.prisma.$transaction(async (tx) => {
      const antes = await tx.os.findUniqueOrThrow({ where: { id }, include: { itensServico: true, itensPeca: true } });
      this.exigirAberta(antes.status);
      const { servicos, pecas } = await this.itensParaOs(tx, itens);
      await tx.osItemServico.deleteMany({ where: { osId: id } });
      await tx.osItemPeca.deleteMany({ where: { osId: id } });
      const depois = await tx.os.update({
        where: { id },
        data: {
          desconto,
          alteradoPor: autorId,
          itensServico: { create: servicos as Prisma.OsItemServicoCreateWithoutOsInput[] },
          itensPeca: { create: pecas as Prisma.OsItemPecaCreateWithoutOsInput[] },
        },
        include: { itensServico: true, itensPeca: true },
      });
      await this.audit.log({ entidade: 'os', entidadeId: id, acao: 'itens_alterados', dadosAntes: antes, dadosDepois: depois }, tx);
      return depois;
    });
  }

  /** RN-REF-003: confere conflito antes (mensagem amigável); o EXCLUDE do banco garante sob concorrência. */
  async agendar(id: string, d: { tecnicoId: string; agendadoPara: Date; duracaoMin?: number }, autorId: string) {
    const agendadoAte = new Date(d.agendadoPara.getTime() + (d.duracaoMin ?? DURACAO_PADRAO_MIN) * 60_000);
    return this.prisma.$transaction(async (tx) => {
      const antes = await tx.os.findUniqueOrThrow({ where: { id } });
      this.exigirAberta(antes.status);
      if (antes.status === 'em_execucao') throw erro(HttpStatus.CONFLICT, 'OS_EM_EXECUCAO', 'OS em execução não pode ser reagendada.');
      const tecnico = await tx.tecnico.findUnique({ where: { id: d.tecnicoId }, include: { usuario: true } });
      if (!tecnico?.ativo || !tecnico.usuario.ativo) throw erro(HttpStatus.UNPROCESSABLE_ENTITY, 'TECNICO_INVALIDO', 'Técnico inexistente ou inativo.');
      const conflito = await tx.os.findFirst({
        where: {
          id: { not: id },
          tecnicoId: d.tecnicoId,
          status: { in: ['agendada', 'em_execucao'] },
          agendadoPara: { lt: agendadoAte },
          agendadoAte: { gt: d.agendadoPara },
        },
      });
      if (conflito) {
        throw new AppError(HttpStatus.CONFLICT, 'AGENDA_CONFLITO', `O técnico já tem a ${conflito.numero} nesse horário.`, {
          osId: conflito.id,
          numero: conflito.numero,
        });
      }
      const depois = await tx.os.update({
        where: { id },
        data: { tecnicoId: d.tecnicoId, agendadoPara: d.agendadoPara, agendadoAte, status: 'agendada', alteradoPor: autorId },
      });
      await this.audit.log({ entidade: 'os', entidadeId: id, acao: 'agendada', dadosAntes: antes, dadosDepois: depois }, tx);
      return depois;
    });
  }

  async iniciar(id: string, u: { sub: string; perfil: Perfil }) {
    return this.prisma.$transaction(async (tx) => {
      const antes = await tx.os.findFirst({ where: { id, ...escopoOs(u) } });
      if (!antes) throw erro(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'OS não encontrada.');
      if (antes.status !== 'agendada') throw erro(HttpStatus.CONFLICT, 'OS_NAO_AGENDADA', 'Só OS agendada pode ser iniciada.');
      const depois = await tx.os.update({ where: { id }, data: { status: 'em_execucao', iniciadaEm: new Date(), alteradoPor: u.sub } });
      await this.audit.log({ entidade: 'os', entidadeId: id, acao: 'iniciada', dadosAntes: antes, dadosDepois: depois }, tx);
      return depois;
    });
  }

  /** RN-REF-008: cancelar exige motivo e perfil gestor (garantido no controller). */
  async cancelar(id: string, motivo: string, autorId: string) {
    return this.prisma.$transaction(async (tx) => {
      const antes = await tx.os.findUniqueOrThrow({ where: { id } });
      this.exigirAberta(antes.status);
      const depois = await tx.os.update({
        where: { id },
        data: { status: 'cancelada', canceladaEm: new Date(), canceladaMotivo: motivo, alteradoPor: autorId },
      });
      await this.audit.log({ entidade: 'os', entidadeId: id, acao: 'cancelada', dadosAntes: antes, dadosDepois: depois }, tx);
      return depois;
    });
  }

  private async itensParaOs(tx: Prisma.TransactionClient, itens: ItemEntrada[]) {
    const { itens: calc } = await calcularItens(tx, itens);
    const base = (i: (typeof calc)[number]) => ({ descricao: i.descricao, qtd: i.qtd, precoUnit: i.precoUnit, total: i.total });
    return {
      servicos: calc.filter((i) => i.tipo === 'servico').map((i) => ({ ...base(i), servico: { connect: { id: i.servicoId! } } })),
      pecas: calc.filter((i) => i.tipo === 'peca').map((i) => ({ ...base(i), peca: { connect: { id: i.pecaId! } } })),
    };
  }

  exigirAberta(status: string) {
    if (ENCERRADAS.includes(status)) throw erro(HttpStatus.CONFLICT, 'OS_ENCERRADA', `OS ${status}; reabra para alterar (RN-REF-010).`);
  }
}
