import { Body, Controller, Get, HttpStatus, Injectable, Module, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { IsBoolean, IsEmail, IsIn, IsOptional, IsString, MinLength } from 'class-validator';
import { PERFIS, type Perfil } from '@refrigeracao/shared';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AppError } from '../common/app-error';
import { Roles, UsuarioAtual, UsuarioJwt } from '../common/auth.decorators';
import { hashSenha, publico } from '../auth/auth.service';
import { SENHA_MIN } from '../auth/auth.controller';

class CriarUsuarioDto {
  @IsString() @MinLength(2) nome: string;
  @IsEmail() email: string;
  @IsIn(PERFIS) perfil: Perfil;
  @IsString() @MinLength(SENHA_MIN) senha: string;
}

class AlterarUsuarioDto {
  @IsOptional() @IsString() @MinLength(2) nome?: string;
  @IsOptional() @IsIn(PERFIS) perfil?: Perfil;
  @IsOptional() @IsBoolean() ativo?: boolean;
}

const portalSoPorConvite = () =>
  new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'PORTAL_SO_POR_CONVITE', 'Login de cliente é criado pelo convite do portal (na ficha do cliente).');

@Injectable()
export class UsuariosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async listar() {
    const lista = await this.prisma.usuario.findMany({ orderBy: { nome: 'asc' } });
    return lista.map(publico);
  }

  async criar(dto: CriarUsuarioDto, autorId: string) {
    if (dto.perfil === 'cliente_portal') throw portalSoPorConvite();
    const senhaHash = await hashSenha(dto.senha);
    return this.prisma.$transaction(async (tx) => {
      const u = await tx.usuario.create({
        data: { nome: dto.nome, email: dto.email.toLowerCase(), perfil: dto.perfil, senhaHash, criadoPor: autorId, alteradoPor: autorId },
      });
      await this.audit.log({ entidade: 'usuario', entidadeId: u.id, acao: 'criado', dadosDepois: publico(u) }, tx);
      return publico(u);
    });
  }

  async alterar(id: string, dto: AlterarUsuarioDto, autorId: string) {
    if (dto.perfil === 'cliente_portal') throw portalSoPorConvite();
    // Evita o admin se trancar fora do sistema.
    if (id === autorId && (dto.ativo === false || (dto.perfil && dto.perfil !== 'admin'))) {
      throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'AUTO_BLOQUEIO', 'Você não pode desativar ou rebaixar o próprio usuário.');
    }
    return this.prisma.$transaction(async (tx) => {
      const antes = await tx.usuario.findUniqueOrThrow({ where: { id } });
      if (antes.perfil === 'cliente_portal' && dto.perfil && dto.perfil !== 'cliente_portal') throw portalSoPorConvite();
      const depois = await tx.usuario.update({ where: { id }, data: { ...dto, alteradoPor: autorId } });
      const mudouAcesso = antes.perfil !== depois.perfil || antes.ativo !== depois.ativo;
      // Mudança de perfil/ativo derruba as sessões para o novo acesso valer já no próximo refresh.
      if (mudouAcesso) {
        await tx.refreshToken.updateMany({ where: { usuarioId: id, revogadoEm: null }, data: { revogadoEm: new Date() } });
      }
      await this.audit.log(
        {
          entidade: 'usuario',
          entidadeId: id,
          acao: antes.perfil !== depois.perfil ? 'perfil_alterado' : 'alterado',
          dadosAntes: publico(antes),
          dadosDepois: publico(depois),
        },
        tx,
      );
      return publico(depois);
    });
  }
}

@Roles('admin')
@Controller('usuarios')
export class UsuariosController {
  constructor(private readonly service: UsuariosService) {}

  @Get()
  listar() {
    return this.service.listar();
  }

  @Post()
  criar(@Body() dto: CriarUsuarioDto, @UsuarioAtual() u: UsuarioJwt) {
    return this.service.criar(dto, u.sub);
  }

  @Patch(':id')
  alterar(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AlterarUsuarioDto, @UsuarioAtual() u: UsuarioJwt) {
    return this.service.alterar(id, dto, u.sub);
  }
}

@Module({ controllers: [UsuariosController], providers: [UsuariosService] })
export class UsuariosModule {}
