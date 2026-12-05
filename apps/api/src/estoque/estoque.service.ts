import { HttpStatus, Injectable } from '@nestjs/common';
import { Prisma, TipoMovEstoque } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AppError } from '../common/app-error';

const D = Prisma.Decimal;

export interface Falta {
  pecaId: string;
  descricao: string;
  necessario: string;
  saldo: string;
}

@Injectable()
export class EstoqueService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** Trava as peças (FOR UPDATE) e devolve o saldo atual: duas baixas simultâneas não leem o mesmo saldo. */
  private async travar(tx: Prisma.TransactionClient, ids: string[]) {
    if (!ids.length) return new Map<string, { saldo: Prisma.Decimal; descricao: string }>();
    const linhas = await tx.$queryRaw<{ id: string; estoque_atual: Prisma.Decimal; descricao: string }[]>`
      SELECT id, estoque_atual, descricao FROM peca WHERE id = ANY(${ids}::uuid[]) FOR UPDATE`;
    return new Map(linhas.map((l) => [l.id, { saldo: new D(l.estoque_atual), descricao: l.descricao }]));
  }

  private async movimentar(
    tx: Prisma.TransactionClient,
    d: { pecaId: string; tipo: TipoMovEstoque; qtd: Prisma.Decimal; osId?: string; motivo?: string; usuarioId: string },
  ) {
    const peca = await tx.peca.update({ where: { id: d.pecaId }, data: { estoqueAtual: { increment: d.qtd } } });
    return tx.movEstoque.create({ data: { ...d, saldoApos: peca.estoqueAtual } });
  }

  async entrada(pecaId: string, qtd: number, motivo: string | undefined, usuarioId: string) {
    return this.prisma.$transaction(async (tx) => {
      await this.travar(tx, [pecaId]);
      const m = await this.movimentar(tx, { pecaId, tipo: 'entrada', qtd: new D(qtd), motivo, usuarioId });
      await this.audit.log({ entidade: 'peca', entidadeId: pecaId, acao: 'estoque_entrada', dadosDepois: m }, tx);
      return m;
    });
  }

  /** Inventário: informa o saldo contado; o sistema registra a diferença. */
  async ajuste(pecaId: string, saldoContado: number, motivo: string, usuarioId: string) {
    return this.prisma.$transaction(async (tx) => {
      const saldo = (await this.travar(tx, [pecaId])).get(pecaId);
      if (!saldo) throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Peça não encontrada.');
      const diferenca = new D(saldoContado).sub(saldo.saldo);
      if (diferenca.isZero()) throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'SEM_DIFERENCA', 'O saldo contado é igual ao atual.');
      const m = await this.movimentar(tx, { pecaId, tipo: 'ajuste', qtd: diferenca, motivo, usuarioId });
      await this.audit.log({ entidade: 'peca', entidadeId: pecaId, acao: 'estoque_ajuste', dadosAntes: { saldo: saldo.saldo }, dadosDepois: m }, tx);
      return m;
    });
  }

  /** Quanto cada peça da OS ainda precisa baixar (já descontado o que foi baixado antes de uma reabertura). */
  private async pendentesDaOs(tx: Prisma.TransactionClient, osId: string) {
    const itens = await tx.osItemPeca.groupBy({ by: ['pecaId'], where: { osId }, _sum: { qtd: true } });
    const baixado = await tx.movEstoque.groupBy({ by: ['pecaId'], where: { osId }, _sum: { qtd: true } });
    const jaBaixado = new Map(baixado.map((b) => [b.pecaId, new D(b._sum.qtd ?? 0).neg()]));
    const ids = [...new Set([...itens.map((i) => i.pecaId), ...jaBaixado.keys()])];
    return ids
      .map((pecaId) => {
        const usado = new D(itens.find((i) => i.pecaId === pecaId)?._sum.qtd ?? 0);
        return { pecaId, delta: usado.sub(jaBaixado.get(pecaId) ?? 0) };
      })
      .filter((p) => !p.delta.isZero());
  }

  /** Peças que ficariam negativas se a OS fosse finalizada agora (alerta da RN-REF-002). */
  async faltasDaOs(osId: string, tx: Prisma.TransactionClient = this.prisma): Promise<Falta[]> {
    const pendentes = (await this.pendentesDaOs(tx, osId)).filter((p) => p.delta.gt(0));
    const pecas = await tx.peca.findMany({ where: { id: { in: pendentes.map((p) => p.pecaId) } } });
    return pendentes.flatMap((p) => {
      const peca = pecas.find((x) => x.id === p.pecaId)!;
      return p.delta.gt(peca.estoqueAtual)
        ? [{ pecaId: p.pecaId, descricao: peca.descricao, necessario: p.delta.toString(), saldo: peca.estoqueAtual.toString() }]
        : [];
    });
  }

  /**
   * Baixa por OS (RF-REF-017, CA-REF-003). Roda dentro da finalização.
   * Saldo insuficiente → 409 com a lista, a menos que um gestor tenha autorizado a OS (RN-REF-002).
   */
  async baixarOs(tx: Prisma.TransactionClient, osId: string, usuarioId: string) {
    const os = await tx.os.findUniqueOrThrow({ where: { id: osId } });
    const pendentes = await this.pendentesDaOs(tx, osId);
    const saldos = await this.travar(tx, pendentes.map((p) => p.pecaId));
    const faltas: Falta[] = pendentes
      .filter((p) => p.delta.gt(saldos.get(p.pecaId)!.saldo))
      .map((p) => ({ pecaId: p.pecaId, descricao: saldos.get(p.pecaId)!.descricao, necessario: p.delta.toString(), saldo: saldos.get(p.pecaId)!.saldo.toString() }));
    if (faltas.length && !os.estoqueAutorizadoPor) {
      throw new AppError(
        HttpStatus.CONFLICT,
        'ESTOQUE_INSUFICIENTE',
        `Estoque insuficiente: ${faltas.map((f) => f.descricao).join(', ')}. Um gestor precisa autorizar a baixa.`,
        { faltas },
      );
    }
    for (const p of pendentes) {
      await this.movimentar(tx, {
        pecaId: p.pecaId,
        tipo: p.delta.gt(0) ? 'saida_os' : 'estorno_os',
        qtd: p.delta.neg(),
        osId,
        motivo: `OS ${os.numero}`,
        usuarioId,
      });
    }
  }

  /** Gestor autoriza a OS a baixar além do saldo (RN-REF-002). */
  async autorizar(osId: string, usuarioId: string) {
    return this.prisma.$transaction(async (tx) => {
      const antes = await tx.os.findUniqueOrThrow({ where: { id: osId } });
      const depois = await tx.os.update({ where: { id: osId }, data: { estoqueAutorizadoPor: usuarioId, estoqueAutorizadoEm: new Date() } });
      await this.audit.log({ entidade: 'os', entidadeId: osId, acao: 'estoque_autorizado', dadosAntes: antes, dadosDepois: depois }, tx);
      return depois;
    });
  }

  /** Peças ativas abaixo do mínimo (RF-REF-021). */
  alertas() {
    return this.prisma.$queryRaw<{ id: string; codigo: string; descricao: string; unidade: string; estoque_atual: string; estoque_min: string }[]>`
      SELECT id, codigo, descricao, unidade, estoque_atual::text, estoque_min::text
      FROM peca WHERE ativo AND estoque_atual < estoque_min ORDER BY descricao`;
  }
}
