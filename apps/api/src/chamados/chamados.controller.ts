import {
  Body, Controller, Get, Module, Param, ParseUUIDPipe, Patch, Post, Query, Res, StreamableFile, UploadedFiles, UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { IsBoolean, IsEnum, IsIn, IsOptional, IsString, IsUUID, Length } from 'class-validator';
import { OrigemChamado, Prioridade, Prisma, StatusChamado } from '@prisma/client';
import type { Response } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService, TAMANHO_MAX } from '../storage/storage.service';
import { ComentariosService } from '../comentarios/comentarios.service';
import { Roles, UsuarioAtual, UsuarioJwt } from '../common/auth.decorators';
import { INTERNOS, ListagemQuery, paginar, VazioUndefined } from '../common/dtos';
import { ChamadosService } from './chamados.service';

const EDITORES = ['admin', 'gestor', 'atendente'] as const;

class CriarChamadoDto {
  @IsUUID() clienteId: string;
  @IsOptional() @VazioUndefined() @IsUUID() localId?: string;
  @IsOptional() @VazioUndefined() @IsUUID() equipamentoId?: string;
  @IsString() @Length(5, 5000) descricao: string;
  @IsEnum(Prioridade) prioridade: Prioridade;
  @IsIn(['interno', 'telefone', 'whatsapp', 'email']) origem: OrigemChamado;
}

class TriagemDto {
  @IsOptional() @IsEnum(StatusChamado) status?: StatusChamado;
  @IsOptional() @IsEnum(Prioridade) prioridade?: Prioridade;
  @IsOptional() @VazioUndefined() @IsString() observacao?: string;
}

class CancelarDto {
  @IsString() @Length(5, 1000) motivo: string;
}

class ComentarioDto {
  @IsString() @Length(1, 5000) corpo: string;
  @IsOptional() @IsBoolean() visivelCliente?: boolean;
}

class ChamadosQuery extends ListagemQuery {
  @IsOptional() @IsEnum(StatusChamado) status?: StatusChamado;
  @IsOptional() @IsEnum(Prioridade) prioridade?: Prioridade;
  @IsOptional() @IsUUID() clienteId?: string;
  /** "abertos" = todos os não encerrados. */
  @IsOptional() @IsIn(['abertos', 'todos']) escopo?: 'abertos' | 'todos';
}

@Roles(...INTERNOS)
@Controller()
export class ChamadosController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly chamados: ChamadosService,
    private readonly comentarios: ComentariosService,
    private readonly storage: StorageService,
  ) {}

  @Get('chamados')
  async listar(@Query() q: ChamadosQuery) {
    const termo = q.q?.trim();
    const where: Prisma.ChamadoWhereInput = {
      ...(q.status && { status: q.status }),
      ...(!q.status && q.escopo !== 'todos' && { status: { notIn: ['concluido', 'cancelado'] } }),
      ...(q.prioridade && { prioridade: q.prioridade }),
      ...(q.clienteId && { clienteId: q.clienteId }),
      ...(termo && {
        OR: [
          { numero: { contains: termo, mode: 'insensitive' } },
          { descricao: { contains: termo, mode: 'insensitive' } },
          { cliente: { nome: { contains: termo, mode: 'insensitive' } } },
        ],
      }),
    };
    const [itens, total] = await this.prisma.$transaction([
      this.prisma.chamado.findMany({
        where,
        include: { cliente: { select: { nome: true } } },
        orderBy: [{ slaVenceEm: 'asc' }],
        ...paginar(q),
      }),
      this.prisma.chamado.count({ where }),
    ]);
    return { itens: itens.map((c) => this.chamados.comSla(c)), total };
  }

  @Get('chamados/:id')
  async obter(@Param('id', ParseUUIDPipe) id: string) {
    const c = await this.chamados.detalhe(id);
    return { ...c, comentarios: await this.comentarios.listar('chamado', id) };
  }

  @Roles(...EDITORES)
  @Post('chamados')
  criar(@Body() dto: CriarChamadoDto, @UsuarioAtual() u: UsuarioJwt) {
    return this.chamados.criar(dto, u.sub);
  }

  @Roles(...EDITORES)
  @Patch('chamados/:id/triagem')
  triagem(@Param('id', ParseUUIDPipe) id: string, @Body() dto: TriagemDto, @UsuarioAtual() u: UsuarioJwt) {
    return this.chamados.triagem(id, dto, u.sub);
  }

  @Roles(...EDITORES)
  @Post('chamados/:id/cancelar')
  cancelar(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CancelarDto, @UsuarioAtual() u: UsuarioJwt) {
    return this.prisma.$transaction((tx) => this.chamados.encerrar(id, dto.motivo, u.sub, tx));
  }

  @Roles(...EDITORES)
  @Post('chamados/:id/anexos')
  @UseInterceptors(FilesInterceptor('arquivos', 10, { limits: { fileSize: TAMANHO_MAX } }))
  anexar(@Param('id', ParseUUIDPipe) id: string, @UploadedFiles() arquivos: Express.Multer.File[], @UsuarioAtual() u: UsuarioJwt) {
    return this.chamados.anexar(id, arquivos ?? [], u.sub);
  }

  @Get('chamados/:id/anexos/:anexoId')
  async baixarAnexo(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('anexoId', ParseUUIDPipe) anexoId: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const a = await this.prisma.chamadoAnexo.findFirstOrThrow({ where: { id: anexoId, chamadoId: id } });
    res.set({ 'Content-Type': a.contentType, 'Content-Disposition': `inline; filename="${encodeURIComponent(a.nome)}"` });
    return new StreamableFile(await this.storage.ler(a.chave));
  }

  @Post('chamados/:id/comentarios')
  async comentar(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ComentarioDto, @UsuarioAtual() u: UsuarioJwt) {
    await this.prisma.chamado.findUniqueOrThrow({ where: { id } });
    return this.comentarios.criar({ entidade: 'chamado', entidadeId: id, autorId: u.sub, corpo: dto.corpo, cliente: false, visivelCliente: dto.visivelCliente });
  }
}

@Module({ controllers: [ChamadosController], providers: [ChamadosService], exports: [ChamadosService] })
export class ChamadosModule {}
