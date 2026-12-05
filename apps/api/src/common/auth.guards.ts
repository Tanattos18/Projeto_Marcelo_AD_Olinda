import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Perfil } from '@refrigeracao/shared';
import { AppError } from './app-error';
import { PUBLIC_KEY, ROLES_KEY, UsuarioJwt } from './auth.decorators';
import { requestContext } from './request-context';

/** Exige Bearer JWT válido, exceto em rotas @Public(). */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly reflector: Reflector,
  ) {}

  canActivate(ctx: ExecutionContext): boolean {
    if (this.reflector.getAllAndOverride<boolean>(PUBLIC_KEY, [ctx.getHandler(), ctx.getClass()])) return true;
    const req = ctx.switchToHttp().getRequest();
    const [tipo, token] = (req.headers.authorization ?? '').split(' ');
    if (tipo !== 'Bearer' || !token) throw new AppError(HttpStatus.UNAUTHORIZED, 'UNAUTHORIZED', 'Não autenticado.');
    try {
      req.usuario = this.jwt.verify<UsuarioJwt>(token);
    } catch {
      throw new AppError(HttpStatus.UNAUTHORIZED, 'TOKEN_INVALID', 'Token inválido ou expirado.');
    }
    requestContext.setUsuario(req.usuario.sub);
    return true;
  }
}

/** RBAC: compara o perfil do JWT com @Roles(). Sem @Roles = qualquer usuário autenticado. */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const perfis = this.reflector.getAllAndOverride<Perfil[]>(ROLES_KEY, [ctx.getHandler(), ctx.getClass()]);
    if (!perfis?.length) return true;
    const usuario: UsuarioJwt | undefined = ctx.switchToHttp().getRequest().usuario;
    if (usuario && perfis.includes(usuario.perfil)) return true;
    throw new AppError(HttpStatus.FORBIDDEN, 'FORBIDDEN', 'Sem permissão para esta ação.');
  }
}
