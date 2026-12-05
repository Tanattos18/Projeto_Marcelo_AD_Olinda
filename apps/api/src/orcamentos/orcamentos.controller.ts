import { Body, Controller, Get, Ip, Module, Param, ParseUUIDPipe, Patch, Post, Query, Res, StreamableFile } from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  ArrayMinSize, IsArray, IsDateString, IsEnum, IsIn, IsNumber, IsOptional, IsString, IsUUID, Length, Min, ValidateIf, ValidateNested,
} from 'class-validator';
import { Prisma, StatusOrcamento, TipoItem } from '@prisma/client';
import type { Response } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { Roles, UsuarioAtual, UsuarioJwt } from '../common/auth.decorators';
import { INTERNOS, ListagemQuery, paginar, VazioUndefined } from '../common/dtos';
import { ChamadosModule } from '../chamados/chamados.controller';
import { OrcamentosService } from './orcamentos.service';
import { OsModule } from '../os/os.controller';
import { OsService } from '../os/os.service';

const EDITORES = ['admin', 'gestor', 'atendente'] as const;

class ItemDto {
  @IsEnum(TipoItem) tipo: TipoItem;
  @ValidateIf((o) => o.tipo === 'servico') @IsUUID() servicoId?: string;
  @ValidateIf((o) => o.tipo === 'peca') @IsUUID() pecaId?: string;
  @IsNumber({ maxDecimalPlaces: 3 }) @Min(0.001) qtd: number;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) precoUnit?: number;
}

class OrcamentoDto {
  @IsArray() @ArrayMinSize(1) @ValidateNested({ each: true }) @Type(() => ItemDto) itens: ItemDto[];
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) desconto: number;
  @IsDateString() validade: string;
  @IsOptional() @VazioUndefined() @IsString() observacoes?: string;
}

class CriarOrcamentoDto extends OrcamentoDto {
  @IsUUID() chamadoId: string;
}

class ReprovarDto {
  @IsString() @Length(5, 1000) motivo: string;
}

class OrcamentosQuery extends ListagemQuery {
  @IsOptional() @IsEnum(StatusOrcamento) status?: StatusOrcamento;
  @IsOptional() @IsUUID() chamadoId?: string;
  @IsOptional() @IsIn(['abertos', 'todos']) escopo?: 'abertos' | 'todos';
}

@Roles(...INTERNOS)
@Controller('orcamentos')
export class OrcamentosController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly orcamentos: OrcamentosService,
    private readonly os: OsService,
  ) {}

  @Get()
  async listar(@Query() q: OrcamentosQuery) {
    const termo = q.q?.trim();
    const where: Prisma.OrcamentoWhereInput = {
      ...(q.status && { status: q.status }),
      ...(!q.status && q.escopo === 'abertos' && { status: { in: ['rascunho', 'enviado'] } }),
      ...(q.chamadoId && { chamadoId: q.chamadoId }),
      ...(termo && {
        OR: [
          { numero: { contains: termo, mode: 'insensitive' } },
          { chamado: { numero: { contains: termo, mode: 'insensitive' } } },
          { chamado: { cliente: { nome: { contains: termo, mode: 'insensitive' } } } },
        ],
      }),
    };
    const [itens, total] = await this.prisma.$transaction([
      this.prisma.orcamento.findMany({
        where,
        include: { chamado: { select: { numero: true, cliente: { select: { nome: true } } } } },
        orderBy: { criadoEm: 'desc' },
        ...paginar(q),
      }),
      this.prisma.orcamento.count({ where }),
    ]);
    return { itens, total };
  }

  @Get(':id')
  obter(@Param('id', ParseUUIDPipe) id: string) {
    return this.prisma.orcamento.findUniqueOrThrow({
      where: { id },
      include: {
        itens: { orderBy: { ordem: 'asc' } },
        chamado: { select: { id: true, numero: true, descricao: true, status: true, cliente: { select: { id: true, nome: true, telefone: true, email: true } } } },
        os: { select: { id: true, numero: true } },
      },
    });
  }

  @Get(':id/pdf')
  async pdf(@Param('id', ParseUUIDPipe) id: string, @Res({ passthrough: true }) res: Response) {
    const { numero, pdf } = await this.orcamentos.gerarPdf(id);
    res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="${numero}.pdf"` });
    return new StreamableFile(pdf);
  }

  @Roles(...EDITORES)
  @Post()
  criar(@Body() dto: CriarOrcamentoDto, @UsuarioAtual() u: UsuarioJwt) {
    const { chamadoId, ...dados } = dto;
    return this.orcamentos.criar(chamadoId, dados, u.sub);
  }

  @Roles(...EDITORES)
  @Patch(':id')
  alterar(@Param('id', ParseUUIDPipe) id: string, @Body() dto: OrcamentoDto, @UsuarioAtual() u: UsuarioJwt) {
    return this.orcamentos.alterar(id, dto, u.sub);
  }

  @Roles(...EDITORES)
  @Post(':id/enviar')
  enviar(@Param('id', ParseUUIDPipe) id: string, @UsuarioAtual() u: UsuarioJwt) {
    return this.orcamentos.enviar(id, u.sub);
  }

  @Roles(...EDITORES)
  @Post(':id/aprovar')
  aprovar(@Param('id', ParseUUIDPipe) id: string, @UsuarioAtual() u: UsuarioJwt, @Ip() ip: string) {
    return this.orcamentos.aprovar(id, { usuarioId: u.sub, ip, via: 'interno' }, (tx, oid) => this.os.gerarDeOrcamento(tx, oid, u.sub));
  }

  @Roles(...EDITORES)
  @Post(':id/reprovar')
  reprovar(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ReprovarDto, @UsuarioAtual() u: UsuarioJwt) {
    return this.orcamentos.reprovar(id, dto.motivo, u.sub);
  }
}

@Module({ imports: [ChamadosModule, OsModule], controllers: [OrcamentosController], providers: [OrcamentosService], exports: [OrcamentosService] })
export class OrcamentosModule {}
