import { HttpStatus, Injectable } from '@nestjs/common';
import { Prisma, TipoItem } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { PdfService } from '../pdf/pdf.service';
import { ChamadosService } from '../chamados/chamados.service';
import { AppError } from '../common/app-error';
import { proximoNumero } from '../common/sequencia';
import { orcamentoHtml } from './orcamento.pdf';

export interface ItemEntrada {
  tipo: TipoItem;
  servicoId?: string;
  pecaId?: string;
  qtd: number;
  /** Se ausente, usa o preço do catálogo. */
  precoUnit?: number;
}

export interface DadosOrcamento {
  itens: ItemEntrada[];
  desconto: number;
  validade: string;
  observacoes?: string;
}

export interface Aprovacao {
  usuarioId: string;
  ip?: string;
  via: 'interno' | 'portal';
}

const D = Prisma.Decimal;
const erro = (status: HttpStatus, code: string, msg: string) => new AppError(status, code, msg);
const hojeGoiania = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });

/** Itens com preço/total calculados (dinheiro em Decimal, nunca float) e descrição copiada do catálogo. */
export async function calcularItens(tx: Prisma.TransactionClient, itens: ItemEntrada[]) {
  const servicos = await tx.servico.findMany({ where: { id: { in: itens.flatMap((i) => i.servicoId ?? []) } } });
  const pecas = await tx.peca.findMany({ where: { id: { in: itens.flatMap((i) => i.pecaId ?? []) } } });
  const calculados = itens.map((i, ordem) => {
    const cat = i.tipo === 'servico' ? servicos.find((s) => s.id === i.servicoId) : pecas.find((p) => p.id === i.pecaId);
    if (!cat?.ativo) throw erro(HttpStatus.UNPROCESSABLE_ENTITY, 'ITEM_INVALIDO', `Item ${ordem + 1}: ${i.tipo} inexistente ou inativo.`);
    const precoUnit = new D(i.precoUnit ?? cat.preco);
    return {
      ordem,
      tipo: i.tipo,
      servicoId: i.tipo === 'servico' ? i.servicoId : null,
      pecaId: i.tipo === 'peca' ? i.pecaId : null,
      descricao: cat.descricao,
      qtd: new D(i.qtd),
      precoUnit,
      total: precoUnit.mul(i.qtd).toDecimalPlaces(2),
    };
  });
  const subtotal = calculados.reduce((s, i) => s.add(i.total), new D(0));
  return { itens: calculados, subtotal };
}

@Injectable()
export class OrcamentosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly pdf: PdfService,
    private readonly chamados: ChamadosService,
  ) {}

  private totais(subtotal: Prisma.Decimal, desconto: number) {
    const d = new D(desconto);
    if (d.gt(subtotal)) throw erro(HttpStatus.UNPROCESSABLE_ENTITY, 'DESCONTO_INVALIDO', 'Desconto maior que o subtotal.');
    return { subtotal, desconto: d, total: subtotal.sub(d) };
  }

  async criar(chamadoId: string, d: DadosOrcamento, autorId: string) {
    return this.prisma.$transaction(async (tx) => {
      const chamado = await tx.chamado.findUniqueOrThrow({ where: { id: chamadoId } });
      if (chamado.status === 'concluido' || chamado.status === 'cancelado') {
        throw erro(HttpStatus.CONFLICT, 'CHAMADO_ENCERRADO', 'Chamado encerrado não recebe orçamento.');
      }
      const { itens, subtotal } = await calcularItens(tx, d.itens);
      const o = await tx.orcamento.create({
        data: {
          numero: await proximoNumero(tx, 'ORC'),
          chamadoId,
          ...this.totais(subtotal, d.desconto),
          validade: new Date(d.validade),
          observacoes: d.observacoes,
          criadoPor: autorId,
          alteradoPor: autorId,
          itens: { create: itens },
        },
        include: { itens: true },
      });
      await this.audit.log({ entidade: 'orcamento', entidadeId: o.id, acao: 'criado', dadosDepois: o }, tx);
      return o;
    });
  }

  /** Só rascunho ou enviado podem mudar; aprovado/reprovado são definitivos. Itens são substituídos por inteiro. */
  async alterar(id: string, d: DadosOrcamento, autorId: string) {
    return this.prisma.$transaction(async (tx) => {
      const antes = await tx.orcamento.findUniqueOrThrow({ where: { id }, include: { itens: true } });
      this.exigirEditavel(antes.status);
      const { itens, subtotal } = await calcularItens(tx, d.itens);
      await tx.orcamentoItem.deleteMany({ where: { orcamentoId: id } });
      const depois = await tx.orcamento.update({
        where: { id },
        data: {
          ...this.totais(subtotal, d.desconto),
          validade: new Date(d.validade),
          observacoes: d.observacoes,
          alteradoPor: autorId,
          itens: { create: itens },
        },
        include: { itens: true },
      });
      await this.audit.log({ entidade: 'orcamento', entidadeId: id, acao: 'alterado', dadosAntes: antes, dadosDepois: depois }, tx);
      return depois;
    });
  }

  async enviar(id: string, autorId: string) {
    return this.prisma.$transaction(async (tx) => {
      const antes = await tx.orcamento.findUniqueOrThrow({ where: { id } });
      this.exigirEditavel(antes.status);
      const depois = await tx.orcamento.update({ where: { id }, data: { status: 'enviado', enviadoEm: new Date(), alteradoPor: autorId } });
      await this.audit.log({ entidade: 'orcamento', entidadeId: id, acao: 'enviado', dadosAntes: antes, dadosDepois: depois }, tx);
      return depois;
    });
  }

  /**
   * Aprovação formal (RN-REF-012/013): registra usuário, IP, data e canal.
   * `depois` roda na mesma transação (a F5 usa para gerar a OS — RN-REF-004).
   */
  async aprovar(
    id: string,
    a: Aprovacao,
    depois?: (tx: Prisma.TransactionClient, orcamentoId: string) => Promise<unknown>,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const antes = await tx.orcamento.findUniqueOrThrow({ where: { id } });
      this.exigirEditavel(antes.status);
      if (antes.validade.toISOString().slice(0, 10) < hojeGoiania()) {
        throw erro(HttpStatus.CONFLICT, 'ORCAMENTO_EXPIRADO', 'Orçamento vencido. Atualize a validade antes de aprovar.');
      }
      const aprovado = await tx.orcamento.update({
        where: { id },
        data: { status: 'aprovado', aprovadoEm: new Date(), aprovadoPor: a.usuarioId, aprovadoIp: a.ip, aprovadoVia: a.via, alteradoPor: a.usuarioId },
      });
      await this.audit.log({ entidade: 'orcamento', entidadeId: id, acao: 'aprovado', dadosAntes: antes, dadosDepois: aprovado, usuarioId: a.usuarioId }, tx);
      const extra = depois ? await depois(tx, id) : undefined;
      return { ...aprovado, gerado: extra };
    });
  }

  /** Reprovado encerra o chamado com o motivo (RN-REF-004). */
  async reprovar(id: string, motivo: string, usuarioId: string) {
    return this.prisma.$transaction(async (tx) => {
      const antes = await tx.orcamento.findUniqueOrThrow({ where: { id } });
      this.exigirEditavel(antes.status);
      const depois = await tx.orcamento.update({
        where: { id },
        data: { status: 'reprovado', reprovadoEm: new Date(), reprovadoMotivo: motivo, alteradoPor: usuarioId },
      });
      await this.audit.log({ entidade: 'orcamento', entidadeId: id, acao: 'reprovado', dadosAntes: antes, dadosDepois: depois, usuarioId }, tx);
      await this.chamados.encerrar(antes.chamadoId, `Orçamento ${antes.numero} reprovado: ${motivo}`, usuarioId, tx);
      return depois;
    });
  }

  async gerarPdf(id: string, where: Prisma.OrcamentoWhereInput = {}) {
    const o = await this.prisma.orcamento.findFirst({
      where: { id, ...where },
      include: {
        itens: { orderBy: { ordem: 'asc' } },
        chamado: { include: { cliente: true, local: true, equipamento: true } },
      },
    });
    if (!o) throw erro(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Orçamento não encontrado.');
    const emp = await this.prisma.empresaConfig.findUniqueOrThrow({ where: { id: 1 } });
    return { numero: o.numero, pdf: await this.pdf.gerar(orcamentoHtml(o, emp)) };
  }

  private exigirEditavel(status: string) {
    if (status === 'aprovado' || status === 'reprovado') {
      throw erro(HttpStatus.CONFLICT, 'ORCAMENTO_FINALIZADO', `Orçamento já ${status}.`);
    }
  }
}
