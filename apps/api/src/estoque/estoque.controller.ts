import { Body, Controller, Get, Module, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { IsEnum, IsNumber, IsOptional, IsString, IsUUID, Length, Min } from 'class-validator';
import { Prisma, TipoMovEstoque } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { Roles, UsuarioAtual, UsuarioJwt } from '../common/auth.decorators';
import { INTERNOS, ListagemQuery, paginar, VazioUndefined } from '../common/dtos';
import { EstoqueService } from './estoque.service';

const ESTOQUISTAS = ['admin', 'gestor', 'estoque'] as const;

class EntradaDto {
  @IsUUID() pecaId: string;
  @IsNumber({ maxDecimalPlaces: 3 }) @Min(0.001) qtd: number;
  @IsOptional() @VazioUndefined() @IsString() @Length(1, 300) motivo?: string;
}
class AjusteDto {
  @IsUUID() pecaId: string;
  @IsNumber({ maxDecimalPlaces: 3 }) @Min(0) saldoContado: number;
  @IsString() @Length(3, 300) motivo: string;
}
class MovQuery extends ListagemQuery {
  @IsOptional() @IsUUID() pecaId?: string;
  @IsOptional() @IsEnum(TipoMovEstoque) tipo?: TipoMovEstoque;
}

@Roles(...INTERNOS)
@Controller()
export class EstoqueController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly estoque: EstoqueService,
  ) {}

  @Get('estoque/movimentacoes')
  async movimentacoes(@Query() q: MovQuery) {
    const where: Prisma.MovEstoqueWhereInput = { ...(q.pecaId && { pecaId: q.pecaId }), ...(q.tipo && { tipo: q.tipo }) };
    const [itens, total] = await this.prisma.$transaction([
      this.prisma.movEstoque.findMany({
        where,
        include: { peca: { select: { codigo: true, descricao: true, unidade: true } }, os: { select: { id: true, numero: true } } },
        orderBy: { data: 'desc' },
        ...paginar(q),
      }),
      this.prisma.movEstoque.count({ where }),
    ]);
    const usuarios = await this.prisma.usuario.findMany({ where: { id: { in: [...new Set(itens.map((i) => i.usuarioId))] } }, select: { id: true, nome: true } });
    const nome = new Map(usuarios.map((u) => [u.id, u.nome]));
    return { itens: itens.map((i) => ({ ...i, usuarioNome: nome.get(i.usuarioId) })), total };
  }

  @Get('estoque/alertas')
  alertas() {
    return this.estoque.alertas();
  }

  @Roles(...ESTOQUISTAS)
  @Post('estoque/entradas')
  entrada(@Body() dto: EntradaDto, @UsuarioAtual() u: UsuarioJwt) {
    return this.estoque.entrada(dto.pecaId, dto.qtd, dto.motivo, u.sub);
  }

  @Roles(...ESTOQUISTAS)
  @Post('estoque/ajustes')
  ajuste(@Body() dto: AjusteDto, @UsuarioAtual() u: UsuarioJwt) {
    return this.estoque.ajuste(dto.pecaId, dto.saldoContado, dto.motivo, u.sub);
  }

  /** Peças da OS sem saldo suficiente (para alertar antes de finalizar). */
  @Get('os/:id/faltas-estoque')
  faltas(@Param('id', ParseUUIDPipe) id: string) {
    return this.estoque.faltasDaOs(id);
  }

  @Roles('admin', 'gestor')
  @Post('os/:id/autorizar-estoque')
  autorizar(@Param('id', ParseUUIDPipe) id: string, @UsuarioAtual() u: UsuarioJwt) {
    return this.estoque.autorizar(id, u.sub);
  }
}

@Module({ controllers: [EstoqueController], providers: [EstoqueService], exports: [EstoqueService] })
export class EstoqueModule {}
