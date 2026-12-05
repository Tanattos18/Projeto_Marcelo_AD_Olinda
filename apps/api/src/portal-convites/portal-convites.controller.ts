import { Body, Controller, Get, HttpStatus, Module, Param, Post } from '@nestjs/common';
import { IsEmail, IsString, IsUUID, Length, MinLength } from 'class-validator';
import { hashSenha } from '../auth/auth.service';
import { SENHA_MIN } from '../auth/auth.controller';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AppError } from '../common/app-error';
import { Public, Roles, UsuarioAtual, UsuarioJwt } from '../common/auth.decorators';
import { gerarToken, hashToken } from '../common/tokens';

const VALIDADE_DIAS = 7; // RN-REF-014

class AceitarConviteDto {
  @IsString() token: string;
  @IsString() @Length(2, 120) nome: string;
  @IsString() @MinLength(SENHA_MIN) senha: string;
}

class CriarConviteDto {
  @IsUUID() clienteId: string;
  @IsEmail() email: string;
}

/** Esqueleto F1: gerar e validar convite. Aceite (definir senha + login do cliente) é F11. */
@Controller('portal-convites')
export class PortalConvitesController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  @Roles('admin', 'gestor', 'atendente')
  @Post()
  async criar(@Body() dto: CriarConviteDto, @UsuarioAtual() u: UsuarioJwt) {
    const { token, hash } = gerarToken();
    const convite = await this.prisma.portalConvite.create({
      data: {
        clienteId: dto.clienteId,
        email: dto.email.toLowerCase(),
        tokenHash: hash,
        expiraEm: new Date(Date.now() + VALIDADE_DIAS * 86_400_000),
        criadoPor: u.sub,
        alteradoPor: u.sub,
      },
    });
    await this.audit.log({ entidade: 'portal_convite', entidadeId: convite.id, acao: 'criado', dadosDepois: convite });
    // O token só existe nesta resposta; no banco fica apenas o hash.
    return { id: convite.id, expiraEm: convite.expiraEm, link: `${process.env.WEB_URL}/convite/${token}` };
  }

  /** Aceite (RN-REF-014: uso único, 7 dias): cria o login do cliente no portal. */
  @Public()
  @Post('aceitar')
  async aceitar(@Body() dto: AceitarConviteDto) {
    const senhaHash = await hashSenha(dto.senha);
    return this.prisma.$transaction(async (tx) => {
      const c = await tx.portalConvite.findUnique({ where: { tokenHash: hashToken(dto.token) } });
      if (!c || c.usadoEm || c.expiraEm < new Date()) {
        throw new AppError(HttpStatus.GONE, 'CONVITE_INVALIDO', 'Convite inválido, expirado ou já utilizado.');
      }
      // Marca como usado antes de criar o login: dois aceites simultâneos não passam.
      const { count } = await tx.portalConvite.updateMany({ where: { id: c.id, usadoEm: null }, data: { usadoEm: new Date() } });
      if (!count) throw new AppError(HttpStatus.GONE, 'CONVITE_INVALIDO', 'Convite já utilizado.');
      if (await tx.usuario.findUnique({ where: { email: c.email } })) {
        throw new AppError(HttpStatus.CONFLICT, 'EMAIL_EM_USO', 'Já existe um login com este e-mail. Use "Esqueci a senha".');
      }
      const u = await tx.usuario.create({
        data: { nome: dto.nome, email: c.email, perfil: 'cliente_portal', clienteId: c.clienteId, senhaHash },
      });
      await this.audit.log({ entidade: 'portal_convite', entidadeId: c.id, acao: 'aceito', dadosDepois: { usuarioId: u.id, email: u.email }, usuarioId: u.id }, tx);
      return { email: u.email };
    });
  }

  @Public()
  @Get('validar/:token')
  async validar(@Param('token') token: string) {
    const c = await this.prisma.portalConvite.findUnique({ where: { tokenHash: hashToken(token) } });
    if (!c || c.usadoEm || c.expiraEm < new Date()) {
      throw new AppError(HttpStatus.GONE, 'CONVITE_INVALIDO', 'Convite inválido, expirado ou já utilizado.');
    }
    return { email: c.email, expiraEm: c.expiraEm };
  }
}

@Module({ controllers: [PortalConvitesController] })
export class PortalConvitesModule {}
