import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Usuario } from '@prisma/client';
import * as argon2 from 'argon2';
import { randomUUID } from 'node:crypto';
import type { LoginResposta, UsuarioPublico } from '@refrigeracao/shared';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AppError } from '../common/app-error';
import { gerarToken, hashToken } from '../common/tokens';

const REFRESH_DIAS = 7;
const RESET_MINUTOS = 60;

export const publico = (u: Usuario): UsuarioPublico => ({
  id: u.id,
  nome: u.nome,
  email: u.email,
  perfil: u.perfil,
  ativo: u.ativo,
});

export const hashSenha = (senha: string) => argon2.hash(senha, { type: argon2.argon2id });

const naoAutenticado = (code = 'INVALID_CREDENTIALS', msg = 'E-mail ou senha inválidos.') =>
  new AppError(HttpStatus.UNAUTHORIZED, code, msg);

/** Envio de e-mail. shortcut: só registra no log; trocar por SMTP real quando houver provedor (backlog). */
@Injectable()
export class MailService {
  private readonly logger = new Logger('Mail');
  async enviarRecuperacao(email: string, link: string) {
    this.logger.log(`[e-mail simulado] Recuperação de senha para ${email}: ${link}`);
  }
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly audit: AuditService,
    private readonly mail: MailService,
  ) {}

  async login(email: string, senha: string): Promise<LoginResposta> {
    const u = await this.prisma.usuario.findUnique({ where: { email: email.toLowerCase() } });
    const ok = !!u && u.ativo && (await argon2.verify(u.senhaHash, senha));
    if (!ok) {
      await this.audit.log({ entidade: 'usuario', entidadeId: u?.id, acao: 'login_falha', dadosDepois: { email } });
      throw naoAutenticado();
    }
    await this.audit.log({ entidade: 'usuario', entidadeId: u.id, acao: 'login', usuarioId: u.id });
    return this.emitir(u, randomUUID());
  }

  /** Rotação: cada refresh token vale uma vez. Reuso de token já trocado revoga a família inteira. */
  async refresh(token: string): Promise<LoginResposta> {
    const rt = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { usuario: true },
    });
    if (!rt || rt.expiraEm < new Date() || !rt.usuario.ativo) throw naoAutenticado('TOKEN_INVALID', 'Sessão expirada.');
    // updateMany condicional evita que duas requisições simultâneas troquem o mesmo token.
    const { count } = await this.prisma.refreshToken.updateMany({
      where: { id: rt.id, revogadoEm: null },
      data: { revogadoEm: new Date() },
    });
    if (count === 0) {
      await this.revogarFamilia(rt.familia);
      await this.audit.log({ entidade: 'usuario', entidadeId: rt.usuarioId, acao: 'refresh_reutilizado', usuarioId: rt.usuarioId });
      throw naoAutenticado('TOKEN_REUSED', 'Sessão inválida. Faça login novamente.');
    }
    return this.emitir(rt.usuario, rt.familia);
  }

  async logout(token: string) {
    const rt = await this.prisma.refreshToken.findUnique({ where: { tokenHash: hashToken(token) } });
    if (!rt) return;
    await this.revogarFamilia(rt.familia);
    await this.audit.log({ entidade: 'usuario', entidadeId: rt.usuarioId, acao: 'logout', usuarioId: rt.usuarioId });
  }

  async me(id: string): Promise<UsuarioPublico> {
    const u = await this.prisma.usuario.findUnique({ where: { id } });
    if (!u || !u.ativo) throw naoAutenticado('TOKEN_INVALID', 'Usuário inativo.');
    return publico(u);
  }

  /** Sempre responde igual, exista ou não o e-mail (não revela cadastro). */
  async esqueciSenha(email: string) {
    const u = await this.prisma.usuario.findUnique({ where: { email: email.toLowerCase() } });
    if (!u || !u.ativo) return;
    const { token, hash } = gerarToken();
    await this.prisma.senhaResetToken.create({
      data: { usuarioId: u.id, tokenHash: hash, expiraEm: new Date(Date.now() + RESET_MINUTOS * 60_000) },
    });
    await this.audit.log({ entidade: 'usuario', entidadeId: u.id, acao: 'recuperacao_solicitada', usuarioId: null });
    await this.mail.enviarRecuperacao(u.email, `${process.env.WEB_URL}/redefinir-senha?token=${token}`);
  }

  async redefinirSenha(token: string, novaSenha: string) {
    const invalido = new AppError(HttpStatus.BAD_REQUEST, 'TOKEN_INVALID', 'Link inválido ou expirado.');
    const rt = await this.prisma.senhaResetToken.findUnique({ where: { tokenHash: hashToken(token) } });
    if (!rt || rt.usadoEm || rt.expiraEm < new Date()) throw invalido;
    const senhaHash = await hashSenha(novaSenha);
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.senhaResetToken.updateMany({
        where: { id: rt.id, usadoEm: null },
        data: { usadoEm: new Date() },
      });
      if (count === 0) throw invalido;
      await tx.usuario.update({ where: { id: rt.usuarioId }, data: { senhaHash, alteradoPor: rt.usuarioId } });
      // Troca de senha derruba todas as sessões abertas.
      await tx.refreshToken.updateMany({
        where: { usuarioId: rt.usuarioId, revogadoEm: null },
        data: { revogadoEm: new Date() },
      });
      await this.audit.log({ entidade: 'usuario', entidadeId: rt.usuarioId, acao: 'senha_redefinida', usuarioId: rt.usuarioId }, tx);
    });
  }

  private async emitir(u: Usuario, familia: string): Promise<LoginResposta> {
    const { token, hash } = gerarToken();
    await this.prisma.refreshToken.create({
      data: { usuarioId: u.id, tokenHash: hash, familia, expiraEm: new Date(Date.now() + REFRESH_DIAS * 86_400_000) },
    });
    return {
      accessToken: this.jwt.sign({ sub: u.id, perfil: u.perfil, ...(u.clienteId && { cli: u.clienteId }) }),
      refreshToken: token,
      usuario: publico(u),
    };
  }

  private revogarFamilia(familia: string) {
    return this.prisma.refreshToken.updateMany({ where: { familia, revogadoEm: null }, data: { revogadoEm: new Date() } });
  }
}
