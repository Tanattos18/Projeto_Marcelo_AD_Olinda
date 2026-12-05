import { HttpStatus, Injectable } from '@nestjs/common';
import { OrigemChamado, Prioridade, Prisma, StatusChamado } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { StorageService } from '../storage/storage.service';
import { AppError } from '../common/app-error';
import { proximoNumero } from '../common/sequencia';
import { SLA_PADRAO, SlaConfig, situacaoSla, TRANSICOES, venceEm } from './sla';

export interface NovoChamado {
  clienteId: string;
  localId?: string;
  equipamentoId?: string;
  descricao: string;
  prioridade: Prioridade;
  origem: OrigemChamado;
}

const invalido = (msg: string) => new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'CHAMADO_INVALIDO', msg);

/** Regras de chamado compartilhadas entre o painel interno e o portal do cliente. */
@Injectable()
export class ChamadosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly storage: StorageService,
  ) {}

  async slaConfig(tx: Prisma.TransactionClient = this.prisma): Promise<SlaConfig> {
    const cfg = await tx.empresaConfig.findUnique({ where: { id: 1 }, select: { slaJson: true } });
    return { ...SLA_PADRAO, ...(cfg?.slaJson as Partial<SlaConfig>) };
  }

  comSla<T extends { criadoEm: Date; slaVenceEm: Date; status: StatusChamado }>(c: T) {
    return { ...c, sla: situacaoSla(c) };
  }

  async criar(d: NovoChamado, autorId: string) {
    return this.prisma.$transaction(async (tx) => {
      const cliente = await tx.cliente.findUnique({ where: { id: d.clienteId } });
      if (!cliente?.ativo) throw invalido('Cliente inexistente ou inativo.');
      if (d.localId) {
        const local = await tx.local.findUnique({ where: { id: d.localId } });
        if (local?.clienteId !== d.clienteId) throw invalido('O local não pertence ao cliente.');
      }
      if (d.equipamentoId) {
        const eq = await tx.equipamento.findUnique({ where: { id: d.equipamentoId }, include: { local: true } });
        if (eq?.local.clienteId !== d.clienteId || (d.localId && eq.localId !== d.localId)) {
          throw invalido('O equipamento não pertence ao cliente/local.');
        }
        d = { ...d, localId: eq.localId };
      }
      const slaHoras = (await this.slaConfig(tx))[d.prioridade];
      const agora = new Date();
      const c = await tx.chamado.create({
        data: {
          ...d,
          numero: await proximoNumero(tx, 'CH'),
          slaHoras,
          slaVenceEm: venceEm(agora, slaHoras),
          criadoEm: agora,
          criadoPor: autorId,
          alteradoPor: autorId,
          historico: { create: { statusPara: 'aberto', prioridadePara: d.prioridade, usuarioId: autorId, observacao: 'Chamado aberto' } },
        },
      });
      await this.audit.log({ entidade: 'chamado', entidadeId: c.id, acao: 'criado', dadosDepois: c }, tx);
      return c;
    });
  }

  /** Triagem: muda status e/ou prioridade; mudança de prioridade recalcula o SLA a partir da abertura (RN-REF-005). */
  async triagem(id: string, d: { status?: StatusChamado; prioridade?: Prioridade; observacao?: string }, autorId: string) {
    return this.prisma.$transaction(async (tx) => {
      const antes = await tx.chamado.findUniqueOrThrow({ where: { id } });
      if (d.status && d.status !== antes.status && !TRANSICOES[antes.status].includes(d.status)) {
        throw new AppError(HttpStatus.CONFLICT, 'TRANSICAO_INVALIDA', `Não é possível ir de "${antes.status}" para "${d.status}".`);
      }
      if (antes.status === 'concluido' || antes.status === 'cancelado') {
        throw new AppError(HttpStatus.CONFLICT, 'CHAMADO_ENCERRADO', 'Chamado encerrado não pode ser alterado.');
      }
      const mudouPrioridade = d.prioridade && d.prioridade !== antes.prioridade;
      const slaHoras = mudouPrioridade ? (await this.slaConfig(tx))[d.prioridade!] : antes.slaHoras;
      const depois = await tx.chamado.update({
        where: { id },
        data: {
          status: d.status ?? antes.status,
          prioridade: d.prioridade ?? antes.prioridade,
          slaHoras,
          slaVenceEm: venceEm(antes.criadoEm, slaHoras),
          ...(d.status === 'concluido' && { encerradoEm: new Date() }),
          alteradoPor: autorId,
        },
      });
      await tx.chamadoHistorico.create({
        data: {
          chamadoId: id,
          statusDe: antes.status,
          statusPara: depois.status,
          ...(mudouPrioridade && { prioridadeDe: antes.prioridade, prioridadePara: depois.prioridade }),
          observacao: d.observacao,
          usuarioId: autorId,
        },
      });
      await this.audit.log({ entidade: 'chamado', entidadeId: id, acao: 'triagem', dadosAntes: antes, dadosDepois: depois }, tx);
      return depois;
    });
  }

  /** Encerra o chamado com motivo (cancelamento ou orçamento reprovado — RN-REF-004). */
  async encerrar(id: string, motivo: string, autorId: string, tx: Prisma.TransactionClient = this.prisma) {
    const antes = await tx.chamado.findUniqueOrThrow({ where: { id } });
    if (antes.status === 'concluido' || antes.status === 'cancelado') {
      throw new AppError(HttpStatus.CONFLICT, 'CHAMADO_ENCERRADO', 'Chamado já encerrado.');
    }
    const depois = await tx.chamado.update({
      where: { id },
      data: { status: 'cancelado', encerradoMotivo: motivo, encerradoEm: new Date(), alteradoPor: autorId },
    });
    await tx.chamadoHistorico.create({
      data: { chamadoId: id, statusDe: antes.status, statusPara: 'cancelado', observacao: motivo, usuarioId: autorId },
    });
    await this.audit.log({ entidade: 'chamado', entidadeId: id, acao: 'cancelado', dadosAntes: antes, dadosDepois: depois }, tx);
    return depois;
  }

  async anexar(chamadoId: string, arquivos: Express.Multer.File[], autorId: string) {
    await this.prisma.chamado.findUniqueOrThrow({ where: { id: chamadoId } });
    arquivos.forEach((a) => this.storage.validar(a));
    const criados = [];
    for (const a of arquivos) {
      const chave = await this.storage.salvar(`chamados/${chamadoId}`, a.buffer, a.mimetype);
      criados.push(
        await this.prisma.chamadoAnexo.create({
          data: { chamadoId, nome: a.originalname, chave, contentType: a.mimetype, tamanho: a.size, criadoPor: autorId },
        }),
      );
    }
    return criados;
  }

  async detalhe(id: string, where: Prisma.ChamadoWhereInput = {}) {
    const c = await this.prisma.chamado.findFirst({
      where: { id, ...where },
      include: {
        cliente: { select: { id: true, nome: true, telefone: true, email: true } },
        local: true,
        equipamento: true,
        anexos: { orderBy: { criadoEm: 'asc' } },
        historico: { orderBy: { criadoEm: 'asc' } },
      },
    });
    if (!c) throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Chamado não encontrado.');
    const usuarios = await this.prisma.usuario.findMany({
      where: { id: { in: c.historico.map((h) => h.usuarioId).filter((x): x is string => !!x) } },
      select: { id: true, nome: true },
    });
    const nome = new Map(usuarios.map((u) => [u.id, u.nome]));
    return this.comSla({ ...c, historico: c.historico.map((h) => ({ ...h, usuarioNome: h.usuarioId ? nome.get(h.usuarioId) : null })) });
  }
}
