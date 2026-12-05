import { Body, Controller, Get, Module, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import {
  ArrayMinSize, IsArray, IsDateString, IsEnum, IsIn, IsInt, IsNumber, IsOptional, IsString, IsUUID, Length, Matches, Max, Min,
} from 'class-validator';
import { Prisma, StatusConta } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { Roles, UsuarioAtual, UsuarioJwt } from '../common/auth.decorators';
import { ListagemQuery, paginar } from '../common/dtos';
import { FinanceiroService } from './financeiro.service';

const FINANCEIRO = ['admin', 'gestor', 'financeiro'] as const;

class FaturarDto {
  @IsInt() @Min(1) @Max(24) parcelas: number;
  @IsDateString() primeiroVencimento: string;
  @IsOptional() @IsInt() @Min(1) @Max(90) intervaloDias = 30;
}
class BaixarDto {
  @IsDateString() pagoEm: string;
  @IsIn(['dinheiro', 'pix', 'cartao_credito', 'cartao_debito', 'boleto', 'transferencia']) formaPagamento: string;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) valorPago?: number;
}
class MotivoDto {
  @IsString() @Length(5, 500) motivo: string;
}
class PagarComissoesDto {
  @IsArray() @ArrayMinSize(1) @IsUUID('4', { each: true }) ids: string[];
}
class ContasQuery extends ListagemQuery {
  @IsOptional() @IsEnum(StatusConta) status?: StatusConta;
  @IsOptional() @IsUUID() osId?: string;
  /** Só abertas com vencimento passado. */
  @IsOptional() @IsIn(['true']) vencidas?: string;
}
class ComissoesQuery {
  @Matches(/^\d{4}-\d{2}$/) mes: string;
  @IsOptional() @IsUUID() usuarioId?: string;
}

const hoje = () => new Date(`${new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })}T00:00:00Z`);

@Controller()
export class FinanceiroController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly fin: FinanceiroService,
  ) {}

  @Roles(...FINANCEIRO)
  @Get('contas-receber')
  async contas(@Query() q: ContasQuery) {
    const termo = q.q?.trim();
    const where: Prisma.ContaReceberWhereInput = {
      ...(q.status && { status: q.status }),
      ...(q.osId && { osId: q.osId }),
      ...(q.vencidas && { status: 'aberta', vencimento: { lt: hoje() } }),
      ...(termo && {
        OR: [
          { os: { numero: { contains: termo, mode: 'insensitive' } } },
          { os: { chamado: { cliente: { nome: { contains: termo, mode: 'insensitive' } } } } },
        ],
      }),
    };
    const [itens, total, soma] = await this.prisma.$transaction([
      this.prisma.contaReceber.findMany({
        where,
        include: { os: { select: { id: true, numero: true, chamado: { select: { cliente: { select: { nome: true } } } } } } },
        orderBy: [{ vencimento: 'asc' }, { parcelaNum: 'asc' }],
        ...paginar(q),
      }),
      this.prisma.contaReceber.count({ where }),
      this.prisma.contaReceber.aggregate({ where, _sum: { valor: true } }),
    ]);
    return { itens, total, somaValor: soma._sum.valor ?? 0 };
  }

  /** Parcelas de uma OS (também para quem vê a OS). */
  @Roles(...FINANCEIRO, 'atendente')
  @Get('os/:id/contas')
  contasDaOs(@Param('id', ParseUUIDPipe) id: string) {
    return this.prisma.contaReceber.findMany({ where: { osId: id }, orderBy: { parcelaNum: 'asc' } });
  }

  @Roles(...FINANCEIRO)
  @Post('os/:id/faturar')
  faturar(@Param('id', ParseUUIDPipe) id: string, @Body() dto: FaturarDto, @UsuarioAtual() u: UsuarioJwt) {
    return this.fin.faturar(id, dto, u.sub);
  }

  @Roles('admin', 'gestor')
  @Post('os/:id/cancelar-faturamento')
  cancelarFaturamento(@Param('id', ParseUUIDPipe) id: string, @Body() dto: MotivoDto, @UsuarioAtual() u: UsuarioJwt) {
    return this.fin.cancelarFaturamento(id, dto.motivo, u.sub);
  }

  @Roles(...FINANCEIRO)
  @Post('contas-receber/:id/baixar')
  baixar(@Param('id', ParseUUIDPipe) id: string, @Body() dto: BaixarDto, @UsuarioAtual() u: UsuarioJwt) {
    return this.fin.baixar(id, dto, u.sub);
  }

  @Roles('admin', 'gestor')
  @Post('contas-receber/:id/estornar')
  estornar(@Param('id', ParseUUIDPipe) id: string, @Body() dto: MotivoDto, @UsuarioAtual() u: UsuarioJwt) {
    return this.fin.estornar(id, dto.motivo, u.sub);
  }

  /** Técnico vê só as próprias comissões. */
  @Roles(...FINANCEIRO, 'tecnico')
  @Get('comissoes')
  comissoes(@Query() q: ComissoesQuery, @UsuarioAtual() u: UsuarioJwt) {
    return this.fin.relatorioComissoes(q.mes, u.perfil === 'tecnico' ? u.sub : q.usuarioId);
  }

  @Roles(...FINANCEIRO)
  @Post('comissoes/pagar')
  pagarComissoes(@Body() dto: PagarComissoesDto, @UsuarioAtual() u: UsuarioJwt) {
    return this.fin.pagarComissoes(dto.ids, u.sub);
  }
}

@Module({ controllers: [FinanceiroController], providers: [FinanceiroService], exports: [FinanceiroService] })
export class FinanceiroModule {}

