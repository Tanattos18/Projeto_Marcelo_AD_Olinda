import { HttpStatus, Injectable } from '@nestjs/common';
import { Prisma, TipoFoto } from '@prisma/client';
import type { Perfil } from '@refrigeracao/shared';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { StorageService } from '../storage/storage.service';
import { AppError } from '../common/app-error';
import { escopoOs } from './os.service';

type Usuario = { sub: string; perfil: Perfil };
export type RespostaChecklist = { pergunta: string; resposta: 'ok' | 'nao_ok' | 'na' | null; obs?: string };

const erro = (status: HttpStatus, code: string, msg: string) => new AppError(status, code, msg);

/** Checklist da OS = perguntas dos modelos dos serviços da OS + respostas já gravadas (nada respondido se perde). */
export function montarChecklist(perguntasModelo: string[], gravado: RespostaChecklist[]): RespostaChecklist[] {
  const porPergunta = new Map(gravado.map((r) => [r.pergunta, r]));
  const perguntas = [...new Set([...perguntasModelo, ...gravado.map((r) => r.pergunta)])];
  return perguntas.map((p) => porPergunta.get(p) ?? { pergunta: p, resposta: null });
}

/**
 * Execução em campo: checklist, fotos, assinatura, diagnóstico/solução, finalização e reabertura.
 * Liberado ao técnico da OS e aos perfis de escritório.
 */
@Injectable()
export class ExecucaoService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly storage: StorageService,
  ) {}

  /** OS acessível ao usuário e ainda em andamento (RN-REF-010: finalizada só muda após reabertura). */
  private async osEditavel(tx: Prisma.TransactionClient, id: string, u: Usuario) {
    const os = await tx.os.findFirst({ where: { id, ...escopoOs(u) } });
    if (!os) throw erro(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'OS não encontrada.');
    if (os.status === 'finalizada' || os.status === 'cancelada') {
      throw erro(HttpStatus.CONFLICT, 'OS_ENCERRADA', `OS ${os.status}; reabra para alterar (RN-REF-010).`);
    }
    return os;
  }

  async checklist(osId: string, tx: Prisma.TransactionClient = this.prisma) {
    const os = await tx.os.findUniqueOrThrow({
      where: { id: osId },
      select: { checklistJson: true, itensServico: { select: { servico: { select: { checklistModelo: { select: { itens: true, ativo: true } } } } } } },
    });
    const perguntas = os.itensServico.flatMap((i) => (i.servico.checklistModelo?.ativo ? i.servico.checklistModelo.itens : []));
    return montarChecklist(perguntas, os.checklistJson as RespostaChecklist[]);
  }

  async salvarChecklist(id: string, respostas: RespostaChecklist[], u: Usuario) {
    return this.prisma.$transaction(async (tx) => {
      await this.osEditavel(tx, id, u);
      await tx.os.update({ where: { id }, data: { checklistJson: respostas as Prisma.InputJsonArray, alteradoPor: u.sub } });
      return this.checklist(id, tx);
    });
  }

  async salvarLaudo(id: string, d: { diagnostico?: string; solucao?: string }, u: Usuario) {
    return this.prisma.$transaction(async (tx) => {
      await this.osEditavel(tx, id, u);
      return tx.os.update({ where: { id }, data: { ...d, alteradoPor: u.sub } });
    });
  }

  async adicionarFotos(
    id: string,
    tipo: TipoFoto,
    arquivos: Express.Multer.File[],
    u: Usuario,
    opc: { criadoOffline?: boolean; idCliente?: string } = {},
  ) {
    await this.osEditavel(this.prisma, id, u);
    if (!arquivos.length) throw erro(HttpStatus.BAD_REQUEST, 'SEM_ARQUIVO', 'Envie ao menos uma foto.');
    arquivos.forEach((a) => this.storage.validar(a, ['image/jpeg', 'image/png', 'image/webp']));
    // Reenvio da mesma foto pelo app (idCliente) devolve a já gravada, sem duplicar.
    if (opc.idCliente) {
      const existente = await this.prisma.osFoto.findUnique({ where: { idCliente: opc.idCliente } });
      if (existente) return [existente];
    }
    const fotos = [];
    for (const a of arquivos) {
      const chave = await this.storage.salvar(`os/${id}`, a.buffer, a.mimetype);
      fotos.push(
        await this.prisma.osFoto.create({
          data: { osId: id, tipo, chave, contentType: a.mimetype, tamanho: a.size, criadoOffline: !!opc.criadoOffline, idCliente: opc.idCliente, criadoPor: u.sub },
        }),
      );
    }
    return fotos;
  }

  /** Assinatura desenhada na tela (PNG) com o nome de quem assinou. */
  async assinar(id: string, arquivo: Express.Multer.File | undefined, nome: string, u: Usuario) {
    if (!arquivo) throw erro(HttpStatus.BAD_REQUEST, 'SEM_ARQUIVO', 'Envie a imagem da assinatura.');
    this.storage.validar(arquivo, ['image/png']);
    return this.prisma.$transaction(async (tx) => {
      await this.osEditavel(tx, id, u);
      const chave = await this.storage.salvar(`os/${id}`, arquivo.buffer, arquivo.mimetype);
      const os = await tx.os.update({ where: { id }, data: { assinaturaUrl: chave, assinaturaNome: nome, alteradoPor: u.sub } });
      await this.audit.log({ entidade: 'os', entidadeId: id, acao: 'assinada', dadosDepois: { assinaturaNome: nome } }, tx);
      return os;
    });
  }

  /**
   * RN-REF-001: só finaliza com diagnóstico, solução e assinatura (em tela ou foto do documento assinado).
   * `extra` roda na mesma transação antes de fechar (a F7 baixa o estoque aqui).
   */
  async finalizar(id: string, u: Usuario, extra?: (tx: Prisma.TransactionClient) => Promise<unknown>) {
    return this.prisma.$transaction(async (tx) => {
      const os = await this.osEditavel(tx, id, u);
      if (os.status !== 'em_execucao') throw erro(HttpStatus.CONFLICT, 'OS_NAO_INICIADA', 'Inicie a execução antes de finalizar.');
      const fotoAssinatura = await tx.osFoto.count({ where: { osId: id, tipo: 'assinatura' } });
      const faltando = [
        !os.diagnostico?.trim() && 'diagnóstico',
        !os.solucao?.trim() && 'solução',
        !os.assinaturaUrl && !fotoAssinatura && 'assinatura ou foto do documento assinado',
      ].filter(Boolean);
      if (faltando.length) {
        throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'OS_INCOMPLETA', `Para finalizar, falta: ${faltando.join(', ')}.`, { faltando });
      }
      await extra?.(tx);
      const depois = await tx.os.update({ where: { id }, data: { status: 'finalizada', finalizadaEm: new Date(), alteradoPor: u.sub } });
      // Chamado conclui quando não resta OS em andamento.
      const abertas = await tx.os.count({ where: { chamadoId: os.chamadoId, status: { in: ['aberta', 'agendada', 'em_execucao'] } } });
      const chamado = await tx.chamado.findUniqueOrThrow({ where: { id: os.chamadoId } });
      if (!abertas && chamado.status !== 'concluido' && chamado.status !== 'cancelado') {
        await tx.chamado.update({ where: { id: chamado.id }, data: { status: 'concluido', encerradoEm: new Date(), alteradoPor: u.sub } });
        await tx.chamadoHistorico.create({
          data: { chamadoId: chamado.id, statusDe: chamado.status, statusPara: 'concluido', observacao: `OS ${os.numero} finalizada`, usuarioId: u.sub },
        });
      }
      await this.audit.log({ entidade: 'os', entidadeId: id, acao: 'finalizada', dadosAntes: os, dadosDepois: depois }, tx);
      return depois;
    });
  }

  /** RN-REF-010: reabrir OS finalizada exige motivo e fica registrado; volta para execução. */
  async reabrir(id: string, motivo: string, u: Usuario) {
    return this.prisma.$transaction(async (tx) => {
      const antes = await tx.os.findUniqueOrThrow({ where: { id } });
      if (antes.status !== 'finalizada') throw erro(HttpStatus.CONFLICT, 'OS_NAO_FINALIZADA', 'Só OS finalizada pode ser reaberta.');
      await tx.osReabertura.create({ data: { osId: id, motivo, usuarioId: u.sub } });
      const depois = await tx.os.update({ where: { id }, data: { status: 'em_execucao', finalizadaEm: null, alteradoPor: u.sub } });
      const chamado = await tx.chamado.findUniqueOrThrow({ where: { id: antes.chamadoId } });
      if (chamado.status === 'concluido') {
        await tx.chamado.update({ where: { id: chamado.id }, data: { status: 'em_atendimento', encerradoEm: null, alteradoPor: u.sub } });
        await tx.chamadoHistorico.create({
          data: { chamadoId: chamado.id, statusDe: 'concluido', statusPara: 'em_atendimento', observacao: `OS ${antes.numero} reaberta: ${motivo}`, usuarioId: u.sub },
        });
      }
      await this.audit.log({ entidade: 'os', entidadeId: id, acao: 'reaberta', dadosAntes: antes, dadosDepois: { ...depois, motivo } }, tx);
      return depois;
    });
  }
}
