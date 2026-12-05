import { Body, Controller, Get, HttpStatus, Module, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  IsArray, IsDateString, IsEnum, IsInt, IsNumber, IsOptional, IsString, IsUUID, Length, Matches, Max, Min, ValidateNested,
} from 'class-validator';
import { Prisma, StatusOs, TipoItem } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AppError } from '../common/app-error';
import { Roles, UsuarioAtual, UsuarioJwt } from '../common/auth.decorators';
import { INTERNOS, ListagemQuery, paginar } from '../common/dtos';
import { escopoOs, OsService } from './os.service';
import { ExecucaoService } from './execucao.service';
import { ExecucaoController } from './execucao.controller';
import { ChecklistModelosController } from './checklist-modelos.controller';
import { EstoqueModule } from '../estoque/estoque.controller';

const EDITORES = ['admin', 'gestor', 'atendente'] as const;

class ItemDto {
  @IsEnum(TipoItem) tipo: TipoItem;
  @IsOptional() @IsUUID() servicoId?: string;
  @IsOptional() @IsUUID() pecaId?: string;
  @IsNumber({ maxDecimalPlaces: 3 }) @Min(0.001) qtd: number;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) precoUnit?: number;
}

class CriarOsDto {
  @IsUUID() chamadoId: string;
  @IsArray() @ValidateNested({ each: true }) @Type(() => ItemDto) itens: ItemDto[];
}

class ItensOsDto {
  @IsArray() @ValidateNested({ each: true }) @Type(() => ItemDto) itens: ItemDto[];
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) desconto: number;
}

class AgendarDto {
  @IsUUID() tecnicoId: string;
  /** ISO 8601 com fuso (ex.: 2026-12-10T09:00:00-03:00). */
  @IsDateString() agendadoPara: string;
  @IsOptional() @IsInt() @Min(15) @Max(24 * 60) duracaoMin?: number;
}

class CancelarDto {
  @IsString() @Length(5, 1000) motivo: string;
}

class OsQuery extends ListagemQuery {
  @IsOptional() @IsEnum(StatusOs) status?: StatusOs;
  @IsOptional() @IsUUID() tecnicoId?: string;
  @IsOptional() @IsUUID() chamadoId?: string;
}

class AgendaQuery {
  @Matches(/^\d{4}-\d{2}-\d{2}$/) data: string;
  /** Quantos dias a partir de `data` (1 = só o dia; 7 = semana). */
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(31) dias = 1;
}

/** Início do dia em Goiânia (UTC-3, sem horário de verão). */
const inicioDia = (data: string) => new Date(`${data}T00:00:00-03:00`);

export const INCLUDE_OS = {
  chamado: { select: { id: true, numero: true, descricao: true, cliente: { select: { id: true, nome: true, telefone: true } }, local: true, equipamento: true } },
  tecnico: { select: { id: true, usuario: { select: { nome: true } } } },
  itensServico: true,
  itensPeca: true,
} satisfies Prisma.OsInclude;

@Roles(...INTERNOS)
@Controller()
export class OsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly os: OsService,
  ) {}

  @Get('os')
  async listar(@Query() q: OsQuery, @UsuarioAtual() u: UsuarioJwt) {
    const termo = q.q?.trim();
    const where: Prisma.OsWhereInput = {
      ...escopoOs(u),
      ...(q.status && { status: q.status }),
      ...(q.tecnicoId && { tecnicoId: q.tecnicoId }),
      ...(q.chamadoId && { chamadoId: q.chamadoId }),
      ...(termo && {
        OR: [
          { numero: { contains: termo, mode: 'insensitive' } },
          { chamado: { cliente: { nome: { contains: termo, mode: 'insensitive' } } } },
        ],
      }),
    };
    const [itens, total] = await this.prisma.$transaction([
      this.prisma.os.findMany({
        where,
        include: { chamado: { select: { numero: true, cliente: { select: { nome: true } } } }, tecnico: { select: { usuario: { select: { nome: true } } } } },
        orderBy: [{ agendadoPara: { sort: 'asc', nulls: 'first' } }, { criadoEm: 'desc' }],
        ...paginar(q),
      }),
      this.prisma.os.count({ where }),
    ]);
    return { itens, total };
  }

  @Get('os/:id')
  async obter(@Param('id', ParseUUIDPipe) id: string, @UsuarioAtual() u: UsuarioJwt) {
    const os = await this.prisma.os.findFirst({ where: { id, ...escopoOs(u) }, include: INCLUDE_OS });
    if (!os) throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'OS não encontrada.');
    return os;
  }

  @Roles(...EDITORES)
  @Post('os')
  criar(@Body() dto: CriarOsDto, @UsuarioAtual() u: UsuarioJwt) {
    return this.os.criarDireta(dto.chamadoId, dto.itens, u.sub);
  }

  @Roles(...EDITORES)
  @Patch('os/:id/itens')
  itens(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ItensOsDto, @UsuarioAtual() u: UsuarioJwt) {
    return this.os.alterarItens(id, dto.itens, dto.desconto, u.sub);
  }

  @Roles(...EDITORES)
  @Patch('os/:id/agendar')
  agendar(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AgendarDto, @UsuarioAtual() u: UsuarioJwt) {
    return this.os.agendar(id, { ...dto, agendadoPara: new Date(dto.agendadoPara) }, u.sub);
  }

  @Post('os/:id/iniciar')
  iniciar(@Param('id', ParseUUIDPipe) id: string, @UsuarioAtual() u: UsuarioJwt) {
    return this.os.iniciar(id, u);
  }

  @Roles('admin', 'gestor')
  @Post('os/:id/cancelar')
  cancelar(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CancelarDto, @UsuarioAtual() u: UsuarioJwt) {
    return this.os.cancelar(id, dto.motivo, u.sub);
  }

  /** Agenda: técnicos ativos com as OS do período (RF-REF-019). Técnico vê só a própria coluna. */
  @Get('agenda')
  async agenda(@Query() q: AgendaQuery, @UsuarioAtual() u: UsuarioJwt) {
    const de = inicioDia(q.data);
    const ate = new Date(de.getTime() + q.dias * 86_400_000);
    const tecnicos = await this.prisma.tecnico.findMany({
      where: { ativo: true, usuario: { ativo: true }, ...(u.perfil === 'tecnico' && { usuarioId: u.sub }) },
      select: {
        id: true,
        especialidades: true,
        usuario: { select: { nome: true } },
        ordens: {
          where: { agendadoPara: { lt: ate }, agendadoAte: { gt: de }, status: { not: 'cancelada' } },
          orderBy: { agendadoPara: 'asc' },
          select: {
            id: true, numero: true, status: true, agendadoPara: true, agendadoAte: true,
            chamado: { select: { numero: true, cliente: { select: { nome: true } }, local: { select: { apelido: true, enderecoJson: true } } } },
          },
        },
      },
      orderBy: { usuario: { nome: 'asc' } },
    });
    const semAgenda = u.perfil === 'tecnico' ? [] : await this.prisma.os.findMany({
      where: { status: 'aberta' },
      select: { id: true, numero: true, chamado: { select: { numero: true, cliente: { select: { nome: true } } } } },
      orderBy: { criadoEm: 'asc' },
      take: 50,
    });
    return { de, ate, tecnicos, semAgenda };
  }
}

@Module({
  imports: [EstoqueModule],
  controllers: [OsController, ExecucaoController, ChecklistModelosController],
  providers: [OsService, ExecucaoService, ExecucaoController],
  exports: [OsService, ExecucaoService, ExecucaoController],
})
export class OsModule {}
