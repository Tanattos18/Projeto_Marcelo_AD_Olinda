import { HttpStatus, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AppError } from '../common/app-error';
import { comissaoDaParcela, dividirParcelas, fracaoBase, REGRA_PADRAO, RegraComissao } from './calculos';

const D = Prisma.Decimal;
const erro = (status: HttpStatus, code: string, msg: string, details?: unknown) => new AppError(status, code, msg, details);
const dia = (iso: string) => new Date(`${iso}T00:00:00Z`);
const somaDias = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);
/** Primeiro dia do mês da data (competência da comissão). */
const competenciaDe = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));

@Injectable()
export class FinanceiroService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** Valor da OS = serviços + peças − desconto, com as partes separadas (para a base da comissão). */
  private async valoresOs(tx: Prisma.TransactionClient, osId: string) {
    const os = await tx.os.findUniqueOrThrow({ where: { id: osId }, include: { itensServico: true, itensPeca: true } });
    const servicos = os.itensServico.reduce((s, i) => s.add(i.total), new D(0));
    const pecas = os.itensPeca.reduce((s, i) => s.add(i.total), new D(0));
    return { os, servicos, pecas, total: servicos.add(pecas).sub(os.desconto) };
  }

  /** Gera as parcelas de uma OS finalizada (RF-REF-022). Uma OS fatura uma vez (contas canceladas não contam). */
  async faturar(osId: string, d: { parcelas: number; primeiroVencimento: string; intervaloDias: number }, usuarioId: string) {
    return this.prisma.$transaction(async (tx) => {
      const { os, total } = await this.valoresOs(tx, osId);
      if (os.status !== 'finalizada') throw erro(HttpStatus.CONFLICT, 'OS_NAO_FINALIZADA', 'Só OS finalizada pode ser faturada.');
      if (total.lte(0)) throw erro(HttpStatus.UNPROCESSABLE_ENTITY, 'OS_SEM_VALOR', 'OS sem valor a faturar.');
      if (await tx.contaReceber.count({ where: { osId, status: { not: 'cancelada' } } })) {
        throw erro(HttpStatus.CONFLICT, 'OS_JA_FATURADA', 'Esta OS já foi faturada.');
      }
      // Faturamento anterior cancelado ocupa os números de parcela; recomeça depois deles.
      const deslocamento = await tx.contaReceber.count({ where: { osId } });
      const valores = dividirParcelas(total, d.parcelas);
      await tx.contaReceber.createMany({
        data: valores.map((valor, i) => ({
          osId,
          parcelaNum: deslocamento + i + 1,
          parcelas: deslocamento + d.parcelas,
          valor,
          vencimento: somaDias(dia(d.primeiroVencimento), i * d.intervaloDias),
          criadoPor: usuarioId,
          alteradoPor: usuarioId,
        })),
      });
      const contas = await tx.contaReceber.findMany({ where: { osId, status: 'aberta' }, orderBy: { parcelaNum: 'asc' } });
      await this.audit.log({ entidade: 'os', entidadeId: osId, acao: 'faturada', dadosDepois: contas }, tx);
      return contas;
    });
  }

  /** Baixa da parcela; gera a comissão do técnico com competência no mês do pagamento (CA-REF-006). */
  async baixar(contaId: string, d: { pagoEm: string; formaPagamento: string; valorPago?: number }, usuarioId: string) {
    return this.prisma.$transaction(async (tx) => {
      const antes = await tx.contaReceber.findUniqueOrThrow({ where: { id: contaId } });
      if (antes.status !== 'aberta') throw erro(HttpStatus.CONFLICT, 'CONTA_NAO_ABERTA', `Parcela já ${antes.status}.`);
      const pagoEm = dia(d.pagoEm);
      const conta = await tx.contaReceber.update({
        where: { id: contaId },
        data: { status: 'paga', pagoEm, valorPago: d.valorPago ?? antes.valor, formaPagamento: d.formaPagamento, alteradoPor: usuarioId },
      });
      const { os, servicos, pecas } = await this.valoresOs(tx, antes.osId);
      const tecnico = os.tecnicoId ? await tx.tecnico.findUnique({ where: { id: os.tecnicoId } }) : null;
      if (tecnico && tecnico.comissaoPct.gt(0)) {
        const cfg = await tx.empresaConfig.findUnique({ where: { id: 1 }, select: { regraComissaoJson: true } });
        const regra = { ...REGRA_PADRAO, ...(cfg?.regraComissaoJson as Partial<RegraComissao>) };
        const { base, valor } = comissaoDaParcela(antes.valor, fracaoBase(regra, servicos, pecas), tecnico.comissaoPct);
        await tx.comissao.create({
          data: { osId: os.id, contaReceberId: contaId, usuarioId: tecnico.usuarioId, base, pct: tecnico.comissaoPct, valor, competencia: competenciaDe(pagoEm) },
        });
      }
      await this.audit.log({ entidade: 'conta_receber', entidadeId: contaId, acao: 'baixada', dadosAntes: antes, dadosDepois: conta, usuarioId }, tx);
      return conta;
    });
  }

  /** Estorno de baixa (gestor): volta a parcela para aberta e remove a comissão, se ainda não paga. */
  async estornar(contaId: string, motivo: string, usuarioId: string) {
    return this.prisma.$transaction(async (tx) => {
      const antes = await tx.contaReceber.findUniqueOrThrow({ where: { id: contaId }, include: { comissao: true } });
      if (antes.status !== 'paga') throw erro(HttpStatus.CONFLICT, 'CONTA_NAO_PAGA', 'Só parcela paga pode ser estornada.');
      if (antes.comissao?.status === 'paga') {
        throw erro(HttpStatus.CONFLICT, 'COMISSAO_PAGA', 'A comissão desta parcela já foi paga ao técnico; estorne-a antes.');
      }
      if (antes.comissao) await tx.comissao.delete({ where: { id: antes.comissao.id } });
      const conta = await tx.contaReceber.update({
        where: { id: contaId },
        data: { status: 'aberta', pagoEm: null, valorPago: null, formaPagamento: null, alteradoPor: usuarioId },
      });
      await this.audit.log({ entidade: 'conta_receber', entidadeId: contaId, acao: 'baixa_estornada', dadosAntes: antes, dadosDepois: { ...conta, motivo }, usuarioId }, tx);
      return conta;
    });
  }

  /** Cancela as parcelas em aberto de uma OS (ex.: refaturar com outro parcelamento). Exige motivo. */
  async cancelarFaturamento(osId: string, motivo: string, usuarioId: string) {
    return this.prisma.$transaction(async (tx) => {
      if (await tx.contaReceber.count({ where: { osId, status: 'paga' } })) {
        throw erro(HttpStatus.CONFLICT, 'TEM_PARCELA_PAGA', 'Há parcela paga; estorne a baixa antes de cancelar o faturamento.');
      }
      const r = await tx.contaReceber.updateMany({
        where: { osId, status: 'aberta' },
        data: { status: 'cancelada', canceladaMotivo: motivo, alteradoPor: usuarioId },
      });
      await this.audit.log({ entidade: 'os', entidadeId: osId, acao: 'faturamento_cancelado', dadosDepois: { parcelas: r.count, motivo }, usuarioId }, tx);
      return { canceladas: r.count };
    });
  }

  async pagarComissoes(ids: string[], usuarioId: string) {
    return this.prisma.$transaction(async (tx) => {
      const r = await tx.comissao.updateMany({ where: { id: { in: ids }, status: 'pendente' }, data: { status: 'paga', pagaEm: new Date() } });
      await this.audit.log({ entidade: 'comissao', acao: 'pagas', dadosDepois: { ids, quantidade: r.count }, usuarioId }, tx);
      return { pagas: r.count };
    });
  }

  /** Relatório do mês: comissões por técnico + total das parcelas baixadas no mês (devem bater — CA-REF-006). */
  async relatorioComissoes(mes: string, usuarioId?: string) {
    const inicio = dia(`${mes}-01`);
    const fim = new Date(Date.UTC(inicio.getUTCFullYear(), inicio.getUTCMonth() + 1, 1));
    const comissoes = await this.prisma.comissao.findMany({
      where: { competencia: inicio, ...(usuarioId && { usuarioId }) },
      include: {
        usuario: { select: { nome: true } },
        os: { select: { id: true, numero: true } },
        contaReceber: { select: { parcelaNum: true, parcelas: true, valor: true, pagoEm: true } },
      },
      orderBy: [{ usuario: { nome: 'asc' } }, { criadoEm: 'asc' }],
    });
    const baixadas = await this.prisma.contaReceber.aggregate({
      where: { status: 'paga', pagoEm: { gte: inicio, lt: fim }, ...(usuarioId && { os: { tecnico: { usuarioId } } }) },
      _sum: { valor: true },
      _count: true,
    });
    const porTecnico = new Map<string, { usuarioId: string; nome: string; base: Prisma.Decimal; valor: Prisma.Decimal; pendente: Prisma.Decimal }>();
    for (const c of comissoes) {
      const t = porTecnico.get(c.usuarioId) ?? { usuarioId: c.usuarioId, nome: c.usuario.nome, base: new D(0), valor: new D(0), pendente: new D(0) };
      t.base = t.base.add(c.base);
      t.valor = t.valor.add(c.valor);
      if (c.status === 'pendente') t.pendente = t.pendente.add(c.valor);
      porTecnico.set(c.usuarioId, t);
    }
    return {
      mes,
      comissoes,
      porTecnico: [...porTecnico.values()],
      totalComissoes: comissoes.reduce((s, c) => s.add(c.valor), new D(0)),
      parcelasBaixadas: { quantidade: baixadas._count, valor: baixadas._sum.valor ?? new D(0) },
    };
  }
}
