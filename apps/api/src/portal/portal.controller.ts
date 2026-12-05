import {
  Body, Controller, Get, HttpStatus, Ip, Module, Param, ParseUUIDPipe, Post, Res, StreamableFile, UploadedFiles, UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { IsIn, IsOptional, IsString, IsUUID, Length } from 'class-validator';
import { TipoDocumento } from '@prisma/client';
import type { Response } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService, TAMANHO_MAX } from '../storage/storage.service';
import { ComentariosService } from '../comentarios/comentarios.service';
import { AppError } from '../common/app-error';
import { Roles, UsuarioAtual, UsuarioJwt } from '../common/auth.decorators';
import { VazioUndefined } from '../common/dtos';
import { ChamadosModule } from '../chamados/chamados.controller';
import { ChamadosService } from '../chamados/chamados.service';
import { OrcamentosModule } from '../orcamentos/orcamentos.controller';
import { OrcamentosService } from '../orcamentos/orcamentos.service';
import { OsModule } from '../os/os.controller';
import { OsService } from '../os/os.service';
import { DocumentosModule, DocumentosService } from '../documentos/documentos.service';

class AbrirChamadoDto {
  @IsString() @Length(5, 5000) descricao: string;
  @IsOptional() @VazioUndefined() @IsUUID() localId?: string;
  @IsOptional() @VazioUndefined() @IsUUID() equipamentoId?: string;
  /** Cliente indica a urgência; a triagem pode ajustar. */
  @IsOptional() @IsIn(['baixa', 'media', 'alta', 'urgente']) prioridade?: 'baixa' | 'media' | 'alta' | 'urgente';
}
class ComentarioDto {
  @IsString() @Length(1, 5000) corpo: string;
}
class MotivoDto {
  @IsString() @Length(5, 1000) motivo: string;
}

const naoEncontrado = () => new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Não encontrado.');
/** Orçamento em rascunho é trabalho interno: o cliente só vê a partir de "enviado". */
const VISIVEIS = ['enviado', 'aprovado', 'reprovado'] as const;

/**
 * Portal do cliente (seção 5.8). Toda consulta é filtrada pelo cliente do login (RN-REF-011);
 * recurso de outro cliente responde 404. Nada de custo, margem ou comissão sai daqui.
 */
@Roles('cliente_portal')
@Controller('portal')
export class PortalController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly chamados: ChamadosService,
    private readonly comentarios: ComentariosService,
    private readonly orcamentos: OrcamentosService,
    private readonly os: OsService,
    private readonly docs: DocumentosService,
    private readonly storage: StorageService,
  ) {}

  private cliente(u: UsuarioJwt) {
    if (!u.cli) throw new AppError(HttpStatus.FORBIDDEN, 'FORBIDDEN', 'Login sem cliente vinculado.');
    return u.cli;
  }

  private async meuChamado(id: string, u: UsuarioJwt) {
    const c = await this.prisma.chamado.findFirst({ where: { id, clienteId: this.cliente(u) } });
    if (!c) throw naoEncontrado();
    return c;
  }

  @Get('resumo')
  async resumo(@UsuarioAtual() u: UsuarioJwt) {
    const clienteId = this.cliente(u);
    const [cliente, abertos, pendentes, notas] = await Promise.all([
      this.prisma.cliente.findUniqueOrThrow({ where: { id: clienteId }, select: { nome: true } }),
      this.prisma.chamado.count({ where: { clienteId, status: { notIn: ['concluido', 'cancelado'] } } }),
      this.prisma.orcamento.count({ where: { chamado: { clienteId }, status: 'enviado' } }),
      this.prisma.nfse.count({ where: { clienteId, status: 'autorizada' } }),
    ]);
    return { cliente: cliente.nome, chamadosAbertos: abertos, orcamentosPendentes: pendentes, notas };
  }

  @Get('chamados')
  async listarChamados(@UsuarioAtual() u: UsuarioJwt) {
    return this.prisma.chamado.findMany({
      where: { clienteId: this.cliente(u) },
      select: { id: true, numero: true, descricao: true, status: true, criadoEm: true, local: { select: { apelido: true } } },
      orderBy: { criadoEm: 'desc' },
      take: 100,
    });
  }

  /** RF-REF-027: o cliente abre chamado (origem portal); fotos vão em /anexos. */
  @Post('chamados')
  abrir(@Body() dto: AbrirChamadoDto, @UsuarioAtual() u: UsuarioJwt) {
    return this.chamados.criar({ ...dto, prioridade: dto.prioridade ?? 'media', clienteId: this.cliente(u), origem: 'portal' }, u.sub);
  }

  @Post('chamados/:id/anexos')
  @UseInterceptors(FilesInterceptor('arquivos', 10, { limits: { fileSize: TAMANHO_MAX } }))
  async anexar(@Param('id', ParseUUIDPipe) id: string, @UploadedFiles() arquivos: Express.Multer.File[], @UsuarioAtual() u: UsuarioJwt) {
    await this.meuChamado(id, u);
    return this.chamados.anexar(id, arquivos ?? [], u.sub);
  }

  /** RF-REF-028: linha do tempo (status, OS, orçamentos, comentários visíveis). Sem notas internas. */
  @Get('chamados/:id')
  async chamado(@Param('id', ParseUUIDPipe) id: string, @UsuarioAtual() u: UsuarioJwt) {
    await this.meuChamado(id, u);
    const c = await this.prisma.chamado.findUniqueOrThrow({
      where: { id },
      select: {
        id: true, numero: true, descricao: true, status: true, criadoEm: true, encerradoMotivo: true,
        local: { select: { apelido: true } },
        equipamento: { select: { tipo: true, marca: true, modelo: true } },
        anexos: { select: { id: true, nome: true, contentType: true } },
        historico: { select: { id: true, statusPara: true, criadoEm: true }, orderBy: { criadoEm: 'asc' } },
        orcamentos: { where: { status: { in: [...VISIVEIS] } }, select: { id: true, numero: true, status: true, total: true, validade: true } },
        ordens: {
          select: { id: true, numero: true, status: true, agendadoPara: true, finalizadaEm: true, tecnico: { select: { usuario: { select: { nome: true } } } } },
        },
      },
    });
    return {
      ...c,
      // Só o primeiro nome do técnico.
      ordens: c.ordens.map(({ tecnico, ...o }) => ({ ...o, tecnico: tecnico?.usuario.nome.split(' ')[0] ?? null })),
      comentarios: await this.comentarios.listar('chamado', id, true),
    };
  }

  @Get('chamados/:id/anexos/:anexoId')
  async anexo(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('anexoId', ParseUUIDPipe) anexoId: string,
    @UsuarioAtual() u: UsuarioJwt,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.meuChamado(id, u);
    const a = await this.prisma.chamadoAnexo.findFirst({ where: { id: anexoId, chamadoId: id } });
    if (!a) throw naoEncontrado();
    res.set({ 'Content-Type': a.contentType });
    return new StreamableFile(await this.storage.ler(a.chave));
  }

  /** RF-REF-031: comentário do cliente, sempre visível à empresa (RN-REF-012). */
  @Post('chamados/:id/comentarios')
  async comentar(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ComentarioDto, @UsuarioAtual() u: UsuarioJwt) {
    await this.meuChamado(id, u);
    return this.comentarios.criar({ entidade: 'chamado', entidadeId: id, autorId: u.sub, corpo: dto.corpo, cliente: true });
  }

  @Get('equipamentos')
  equipamentos(@UsuarioAtual() u: UsuarioJwt) {
    return this.prisma.local.findMany({
      where: { clienteId: this.cliente(u), ativo: true },
      select: {
        id: true, apelido: true, enderecoJson: true,
        equipamentos: { where: { ativo: true }, select: { id: true, tipo: true, marca: true, modelo: true, capacidade: true, serie: true, garantiaFim: true } },
      },
      orderBy: { apelido: 'asc' },
    });
  }

  @Get('orcamentos')
  orcamentosLista(@UsuarioAtual() u: UsuarioJwt) {
    return this.prisma.orcamento.findMany({
      where: { chamado: { clienteId: this.cliente(u) }, status: { in: [...VISIVEIS] } },
      select: {
        id: true, numero: true, status: true, subtotal: true, desconto: true, total: true, validade: true, aprovadoEm: true, reprovadoMotivo: true,
        chamado: { select: { numero: true, descricao: true } },
        itens: { select: { tipo: true, descricao: true, qtd: true, precoUnit: true, total: true }, orderBy: { ordem: 'asc' } },
      },
      orderBy: { criadoEm: 'desc' },
    });
  }

  private async meuOrcamento(id: string, u: UsuarioJwt) {
    const o = await this.prisma.orcamento.findFirst({ where: { id, chamado: { clienteId: this.cliente(u) }, status: { in: [...VISIVEIS] } } });
    if (!o) throw naoEncontrado();
    return o;
  }

  /** RF-REF-029 / RN-REF-013: aprovação formal pelo portal (IP + data + usuário) e geração da OS. */
  @Post('orcamentos/:id/aprovar')
  async aprovar(@Param('id', ParseUUIDPipe) id: string, @UsuarioAtual() u: UsuarioJwt, @Ip() ip: string) {
    await this.meuOrcamento(id, u);
    const r = await this.orcamentos.aprovar(id, { usuarioId: u.sub, ip, via: 'portal' }, (tx, oid) => this.os.gerarDeOrcamento(tx, oid, u.sub));
    return { id: r.id, status: r.status, aprovadoEm: r.aprovadoEm };
  }

  @Post('orcamentos/:id/reprovar')
  async reprovar(@Param('id', ParseUUIDPipe) id: string, @Body() dto: MotivoDto, @UsuarioAtual() u: UsuarioJwt) {
    await this.meuOrcamento(id, u);
    const r = await this.orcamentos.reprovar(id, dto.motivo, u.sub);
    return { id: r.id, status: r.status };
  }

  @Get('nfse')
  nfse(@UsuarioAtual() u: UsuarioJwt) {
    return this.prisma.nfse.findMany({
      where: { clienteId: this.cliente(u), status: { in: ['autorizada', 'cancelada'] } },
      select: { id: true, numero: true, status: true, valor: true, emitidaEm: true, pdfUrl: true, os: { select: { numero: true } } },
      orderBy: { criadoEm: 'desc' },
    });
  }

  /** RF-REF-030: PDFs de orçamento, OS e NFS-e do próprio cliente. */
  @Get('documentos/:tipo/:id')
  async documento(
    @Param('tipo') tipo: string,
    @Param('id', ParseUUIDPipe) id: string,
    @UsuarioAtual() u: UsuarioJwt,
    @Res({ passthrough: true }) res: Response,
  ) {
    const clienteId = this.cliente(u);
    const dono =
      tipo === 'orcamento'
        ? await this.prisma.orcamento.count({ where: { id, chamado: { clienteId }, status: { in: [...VISIVEIS] } } })
        : tipo === 'os'
          ? await this.prisma.os.count({ where: { id, chamado: { clienteId } } })
          : tipo === 'nfse'
            ? await this.prisma.nfse.count({ where: { id, clienteId, status: { in: ['autorizada', 'cancelada'] } } })
            : 0;
    if (!dono) throw naoEncontrado();
    const { nome, conteudo } = await this.docs.pdf(tipo as TipoDocumento, id);
    res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="${nome}.pdf"` });
    return Buffer.isBuffer(conteudo) ? new StreamableFile(conteudo) : new StreamableFile(conteudo);
  }
}

@Module({ imports: [ChamadosModule, OrcamentosModule, OsModule, DocumentosModule], controllers: [PortalController] })
export class PortalModule {}
