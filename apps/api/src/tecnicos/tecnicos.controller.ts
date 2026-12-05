import { Body, Controller, Get, HttpStatus, Module, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { OmitType, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsNumber, IsOptional, IsString, IsUUID, Max, Min } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AppError } from '../common/app-error';
import { Roles, UsuarioAtual, UsuarioJwt } from '../common/auth.decorators';
import { INTERNOS } from '../common/dtos';

class TecnicoDto {
  @IsUUID() usuarioId: string;
  /** Lista livre; duplicadas e vazias são descartadas. */
  @Transform(({ value }) =>
    Array.isArray(value) ? [...new Set(value.map((v: unknown) => String(v).trim()).filter(Boolean))] : value,
  )
  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  especialidades: string[];
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) custoHora: number;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(100) comissaoPct: number;
  @IsOptional() @IsBoolean() ativo?: boolean;
}
class AlterarTecnicoDto extends PartialType(OmitType(TecnicoDto, ['usuarioId'])) {}

const comUsuario = { usuario: { select: { id: true, nome: true, email: true, ativo: true } } };

@Roles(...INTERNOS)
@Controller('tecnicos')
export class TecnicosController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  listar() {
    return this.prisma.tecnico.findMany({ include: comUsuario, orderBy: { usuario: { nome: 'asc' } } });
  }

  /** Usuários com perfil técnico que ainda não têm ficha de técnico. */
  @Roles('admin', 'gestor')
  @Get('usuarios-disponiveis')
  disponiveis() {
    return this.prisma.usuario.findMany({
      where: { perfil: 'tecnico', ativo: true, tecnico: null },
      select: { id: true, nome: true, email: true },
      orderBy: { nome: 'asc' },
    });
  }

  @Roles('admin', 'gestor')
  @Post()
  criar(@Body() dto: TecnicoDto, @UsuarioAtual() u: UsuarioJwt) {
    return this.prisma.$transaction(async (tx) => {
      const usuario = await tx.usuario.findUnique({ where: { id: dto.usuarioId } });
      if (usuario?.perfil !== 'tecnico') {
        throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'USUARIO_NAO_TECNICO', 'O usuário precisa ter o perfil Técnico.');
      }
      const t = await tx.tecnico.create({ data: { ...dto, criadoPor: u.sub, alteradoPor: u.sub }, include: comUsuario });
      await this.audit.log({ entidade: 'tecnico', entidadeId: t.id, acao: 'criado', dadosDepois: t }, tx);
      return t;
    });
  }

  @Roles('admin', 'gestor')
  @Patch(':id')
  alterar(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AlterarTecnicoDto, @UsuarioAtual() u: UsuarioJwt) {
    return this.prisma.$transaction(async (tx) => {
      const antes = await tx.tecnico.findUniqueOrThrow({ where: { id } });
      const depois = await tx.tecnico.update({ where: { id }, data: { ...dto, alteradoPor: u.sub }, include: comUsuario });
      await this.audit.log({ entidade: 'tecnico', entidadeId: id, acao: 'alterado', dadosAntes: antes, dadosDepois: depois }, tx);
      return depois;
    });
  }
}

@Module({ controllers: [TecnicosController] })
export class TecnicosModule {}
