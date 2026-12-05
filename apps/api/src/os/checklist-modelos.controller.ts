import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsOptional, IsString, Length } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { Roles, UsuarioAtual, UsuarioJwt } from '../common/auth.decorators';
import { INTERNOS } from '../common/dtos';

class ModeloDto {
  @IsString() @Length(2, 100) nome: string;
  /** Uma pergunta por item; vazias e repetidas são descartadas. */
  @Transform(({ value }) =>
    Array.isArray(value) ? [...new Set(value.map((v: unknown) => String(v).trim()).filter(Boolean))] : value,
  )
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @IsString({ each: true })
  itens: string[];
  @IsOptional() @IsBoolean() ativo?: boolean;
}
class AlterarModeloDto extends PartialType(ModeloDto) {}

/** Modelos de checklist por tipo de serviço (RF-REF-015). */
@Roles(...INTERNOS)
@Controller('checklist-modelos')
export class ChecklistModelosController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  listar() {
    return this.prisma.checklistModelo.findMany({
      orderBy: { nome: 'asc' },
      include: { servicos: { select: { id: true, codigo: true, descricao: true } } },
    });
  }

  @Roles('admin', 'gestor')
  @Post()
  criar(@Body() dto: ModeloDto, @UsuarioAtual() u: UsuarioJwt) {
    return this.prisma.$transaction(async (tx) => {
      const m = await tx.checklistModelo.create({ data: { ...dto, criadoPor: u.sub, alteradoPor: u.sub } });
      await this.audit.log({ entidade: 'checklist_modelo', entidadeId: m.id, acao: 'criado', dadosDepois: m }, tx);
      return m;
    });
  }

  @Roles('admin', 'gestor')
  @Patch(':id')
  alterar(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AlterarModeloDto, @UsuarioAtual() u: UsuarioJwt) {
    return this.prisma.$transaction(async (tx) => {
      const antes = await tx.checklistModelo.findUniqueOrThrow({ where: { id } });
      const depois = await tx.checklistModelo.update({ where: { id }, data: { ...dto, alteradoPor: u.sub } });
      await this.audit.log({ entidade: 'checklist_modelo', entidadeId: id, acao: 'alterado', dadosAntes: antes, dadosDepois: depois }, tx);
      return depois;
    });
  }
}
