import { Body, Controller, Get, Module, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { PartialType } from '@nestjs/swagger';
import { IsBoolean, IsNumber, IsOptional, IsString, IsUUID, Length, Matches, Min, ValidateIf } from 'class-validator';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { Roles, UsuarioAtual, UsuarioJwt } from '../common/auth.decorators';
import { filtroSituacao, INTERNOS, ListagemQuery, paginar } from '../common/dtos';

const Dinheiro = () => IsNumber({ maxDecimalPlaces: 2 });

class ServicoDto {
  @IsString() @Length(1, 30) codigo: string;
  @IsString() @Length(2, 200) descricao: string;
  @Dinheiro() @Min(0) preco: number;
  @Dinheiro() @Min(0) custo: number;
  @IsOptional() @IsBoolean() ativo?: boolean;
  /** null remove o checklist do serviço. */
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID() checklistModeloId?: string | null;
  /** Item da lista de serviços (LC 116), ex.: 14.01. */
  @IsOptional() @ValidateIf((_, v) => v !== null && v !== '') @Matches(/^\d{1,2}\.\d{2}$/, { message: 'código fiscal no formato 14.01' }) codigoFiscal?: string | null;
}
class AlterarServicoDto extends PartialType(ServicoDto) {}

/** Sem estoqueAtual: ele só muda por movimentação de estoque (F7). */
class PecaDto {
  @IsString() @Length(1, 30) codigo: string;
  @IsString() @Length(2, 200) descricao: string;
  @IsString() @Length(1, 10) unidade: string;
  @Dinheiro() @Min(0) preco: number;
  @Dinheiro() @Min(0) custo: number;
  @IsNumber({ maxDecimalPlaces: 3 }) @Min(0) estoqueMin: number;
  @IsOptional() @IsBoolean() ativo?: boolean;
}
class AlterarPecaDto extends PartialType(PecaDto) {}

const busca = (q?: string) =>
  q?.trim()
    ? {
        OR: [
          { codigo: { contains: q.trim(), mode: Prisma.QueryMode.insensitive } },
          { descricao: { contains: q.trim(), mode: Prisma.QueryMode.insensitive } },
        ],
      }
    : {};

@Roles(...INTERNOS)
@Controller()
export class CatalogoController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  @Get('servicos')
  async listarServicos(@Query() q: ListagemQuery) {
    const where = { ...filtroSituacao(q.situacao), ...busca(q.q) };
    const [itens, total] = await this.prisma.$transaction([
      this.prisma.servico.findMany({ where, orderBy: { descricao: 'asc' }, ...paginar(q) }),
      this.prisma.servico.count({ where }),
    ]);
    return { itens, total };
  }

  @Roles('admin', 'gestor')
  @Post('servicos')
  criarServico(@Body() dto: ServicoDto, @UsuarioAtual() u: UsuarioJwt) {
    return this.prisma.$transaction(async (tx) => {
      const s = await tx.servico.create({ data: { ...dto, criadoPor: u.sub, alteradoPor: u.sub } });
      await this.audit.log({ entidade: 'servico', entidadeId: s.id, acao: 'criado', dadosDepois: s }, tx);
      return s;
    });
  }

  @Roles('admin', 'gestor')
  @Patch('servicos/:id')
  alterarServico(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AlterarServicoDto, @UsuarioAtual() u: UsuarioJwt) {
    return this.prisma.$transaction(async (tx) => {
      const antes = await tx.servico.findUniqueOrThrow({ where: { id } });
      const depois = await tx.servico.update({ where: { id }, data: { ...dto, alteradoPor: u.sub } });
      await this.audit.log({ entidade: 'servico', entidadeId: id, acao: 'alterado', dadosAntes: antes, dadosDepois: depois }, tx);
      return depois;
    });
  }

  @Get('pecas')
  async listarPecas(@Query() q: ListagemQuery) {
    const where = { ...filtroSituacao(q.situacao), ...busca(q.q) };
    const [itens, total] = await this.prisma.$transaction([
      this.prisma.peca.findMany({ where, orderBy: { descricao: 'asc' }, ...paginar(q) }),
      this.prisma.peca.count({ where }),
    ]);
    return { itens, total };
  }

  @Roles('admin', 'gestor', 'estoque')
  @Post('pecas')
  criarPeca(@Body() dto: PecaDto, @UsuarioAtual() u: UsuarioJwt) {
    return this.prisma.$transaction(async (tx) => {
      const p = await tx.peca.create({ data: { ...dto, criadoPor: u.sub, alteradoPor: u.sub } });
      await this.audit.log({ entidade: 'peca', entidadeId: p.id, acao: 'criado', dadosDepois: p }, tx);
      return p;
    });
  }

  @Roles('admin', 'gestor', 'estoque')
  @Patch('pecas/:id')
  alterarPeca(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AlterarPecaDto, @UsuarioAtual() u: UsuarioJwt) {
    return this.prisma.$transaction(async (tx) => {
      const antes = await tx.peca.findUniqueOrThrow({ where: { id } });
      const depois = await tx.peca.update({ where: { id }, data: { ...dto, alteradoPor: u.sub } });
      await this.audit.log({ entidade: 'peca', entidadeId: id, acao: 'alterado', dadosAntes: antes, dadosDepois: depois }, tx);
      return depois;
    });
  }
}

@Module({ controllers: [CatalogoController] })
export class CatalogoModule {}
