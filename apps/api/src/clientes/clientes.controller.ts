import { Body, Controller, Get, Module, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsDateString, IsEmail, IsOptional, IsString, Length, ValidateNested } from 'class-validator';
import { Prisma } from '@prisma/client';
import { mascararCpfCnpj } from '@refrigeracao/shared';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { Roles, UsuarioAtual, UsuarioJwt } from '../common/auth.decorators';
import {
  EnderecoDto, filtroSituacao, INTERNOS, IsCpfCnpj, ListagemQuery, paginar, SoDigitos, VazioUndefined,
} from '../common/dtos';

const EDITORES = ['admin', 'gestor', 'atendente'] as const;

/** O tipo (PF/PJ) não vem do cliente: é deduzido do documento (11 dígitos = CPF, 14 = CNPJ). */
class ClienteDto {
  @IsString() @Length(2, 200) nome: string;
  @IsOptional() @VazioUndefined() @IsString() nomeFantasia?: string;
  @SoDigitos() @IsCpfCnpj() cpfCnpj: string;
  @IsOptional() @VazioUndefined() @IsEmail() email?: string;
  @IsOptional() @VazioUndefined() @IsString() telefone?: string;
  @ValidateNested() @Type(() => EnderecoDto) enderecoJson: EnderecoDto;
  @IsOptional() @VazioUndefined() @IsString() obs?: string;
  @IsOptional() @IsBoolean() consentimentoComunicacao?: boolean;
  @IsOptional() @IsBoolean() ativo?: boolean;
}
class AlterarClienteDto extends PartialType(ClienteDto) {}

class LocalDto {
  @IsString() @Length(1, 100) apelido: string;
  @ValidateNested() @Type(() => EnderecoDto) enderecoJson: EnderecoDto;
  @IsOptional() @VazioUndefined() @IsString() contato?: string;
  @IsOptional() @VazioUndefined() @IsString() acesso?: string;
  @IsOptional() @IsBoolean() ativo?: boolean;
}
class AlterarLocalDto extends PartialType(LocalDto) {}

class EquipamentoDto {
  @IsString() @Length(1, 60) tipo: string;
  @IsOptional() @VazioUndefined() @IsString() marca?: string;
  @IsOptional() @VazioUndefined() @IsString() modelo?: string;
  @IsOptional() @VazioUndefined() @IsString() serie?: string;
  @IsOptional() @VazioUndefined() @IsString() capacidade?: string;
  @IsOptional() @VazioUndefined() @IsDateString() garantiaFim?: string;
  @IsOptional() @IsBoolean() ativo?: boolean;
}
class AlterarEquipamentoDto extends PartialType(EquipamentoDto) {}

/** class-transformer gera instâncias; o Prisma quer JSON puro. */
const json = <T extends { enderecoJson?: EnderecoDto }>(d: T) => ({
  ...d,
  enderecoJson: d.enderecoJson ? ({ ...d.enderecoJson } as Prisma.InputJsonObject) : undefined,
});
const data = (d?: string) => (d ? new Date(d) : d);
const tipoDe = (cpfCnpj: string) => (cpfCnpj.length === 11 ? 'PF' : 'PJ');

@Roles(...INTERNOS)
@Controller()
export class ClientesController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  @Get('clientes')
  async listar(@Query() q: ListagemQuery) {
    const termo = q.q?.trim();
    const digitos = termo?.replace(/\D/g, '');
    const where: Prisma.ClienteWhereInput = {
      ...filtroSituacao(q.situacao),
      ...(termo && {
        OR: [
          { nome: { contains: termo, mode: 'insensitive' } },
          { nomeFantasia: { contains: termo, mode: 'insensitive' } },
          ...(digitos ? [{ cpfCnpj: { contains: digitos } }] : []),
        ],
      }),
    };
    const [itens, total] = await this.prisma.$transaction([
      this.prisma.cliente.findMany({ where, orderBy: { nome: 'asc' }, ...paginar(q) }),
      this.prisma.cliente.count({ where }),
    ]);
    // LGPD: documento mascarado na listagem; completo só no detalhe.
    return { itens: itens.map((c) => ({ ...c, cpfCnpj: mascararCpfCnpj(c.cpfCnpj) })), total };
  }

  @Get('clientes/:id')
  obter(@Param('id', ParseUUIDPipe) id: string) {
    return this.prisma.cliente.findUniqueOrThrow({
      where: { id },
      include: {
        locais: {
          orderBy: { apelido: 'asc' },
          include: { equipamentos: { orderBy: { tipo: 'asc' } } },
        },
      },
    });
  }

  @Roles(...EDITORES)
  @Post('clientes')
  criar(@Body() dto: ClienteDto, @UsuarioAtual() u: UsuarioJwt) {
    return this.prisma.$transaction(async (tx) => {
      const c = await tx.cliente.create({
        data: {
          ...json(dto),
          tipo: tipoDe(dto.cpfCnpj),
          consentimentoEm: dto.consentimentoComunicacao ? new Date() : null,
          criadoPor: u.sub,
          alteradoPor: u.sub,
        },
      });
      await this.audit.log({ entidade: 'cliente', entidadeId: c.id, acao: 'criado', dadosDepois: c }, tx);
      return c;
    });
  }

  @Roles(...EDITORES)
  @Patch('clientes/:id')
  alterar(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AlterarClienteDto, @UsuarioAtual() u: UsuarioJwt) {
    return this.prisma.$transaction(async (tx) => {
      const antes = await tx.cliente.findUniqueOrThrow({ where: { id } });
      const mudouConsentimento =
        dto.consentimentoComunicacao !== undefined && dto.consentimentoComunicacao !== antes.consentimentoComunicacao;
      const depois = await tx.cliente.update({
        where: { id },
        data: {
          ...json(dto),
          ...(dto.cpfCnpj && { tipo: tipoDe(dto.cpfCnpj) }),
          ...(mudouConsentimento && { consentimentoEm: dto.consentimentoComunicacao ? new Date() : null }),
          alteradoPor: u.sub,
        },
      });
      const acao = dto.ativo === false && antes.ativo ? 'inativado' : 'alterado';
      await this.audit.log({ entidade: 'cliente', entidadeId: id, acao, dadosAntes: antes, dadosDepois: depois }, tx);
      return depois;
    });
  }

  @Roles(...EDITORES)
  @Post('clientes/:id/locais')
  criarLocal(@Param('id', ParseUUIDPipe) clienteId: string, @Body() dto: LocalDto, @UsuarioAtual() u: UsuarioJwt) {
    return this.prisma.$transaction(async (tx) => {
      const l = await tx.local.create({ data: { ...json(dto), clienteId, criadoPor: u.sub, alteradoPor: u.sub } });
      await this.audit.log({ entidade: 'local', entidadeId: l.id, acao: 'criado', dadosDepois: l }, tx);
      return l;
    });
  }

  @Roles(...EDITORES)
  @Patch('locais/:id')
  alterarLocal(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AlterarLocalDto, @UsuarioAtual() u: UsuarioJwt) {
    return this.prisma.$transaction(async (tx) => {
      const antes = await tx.local.findUniqueOrThrow({ where: { id } });
      const depois = await tx.local.update({ where: { id }, data: { ...json(dto), alteradoPor: u.sub } });
      await this.audit.log({ entidade: 'local', entidadeId: id, acao: 'alterado', dadosAntes: antes, dadosDepois: depois }, tx);
      return depois;
    });
  }

  @Roles(...EDITORES)
  @Post('locais/:id/equipamentos')
  criarEquipamento(@Param('id', ParseUUIDPipe) localId: string, @Body() dto: EquipamentoDto, @UsuarioAtual() u: UsuarioJwt) {
    return this.prisma.$transaction(async (tx) => {
      const e = await tx.equipamento.create({
        data: { ...dto, garantiaFim: data(dto.garantiaFim), localId, criadoPor: u.sub, alteradoPor: u.sub },
      });
      await this.audit.log({ entidade: 'equipamento', entidadeId: e.id, acao: 'criado', dadosDepois: e }, tx);
      return e;
    });
  }

  @Roles(...EDITORES)
  @Patch('equipamentos/:id')
  alterarEquipamento(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AlterarEquipamentoDto,
    @UsuarioAtual() u: UsuarioJwt,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const antes = await tx.equipamento.findUniqueOrThrow({ where: { id } });
      const depois = await tx.equipamento.update({
        where: { id },
        data: { ...dto, garantiaFim: data(dto.garantiaFim), alteradoPor: u.sub },
      });
      await this.audit.log({ entidade: 'equipamento', entidadeId: id, acao: 'alterado', dadosAntes: antes, dadosDepois: depois }, tx);
      return depois;
    });
  }
}

@Module({ controllers: [ClientesController] })
export class ClientesModule {}
