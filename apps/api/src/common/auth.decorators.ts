import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import type { Perfil } from '@refrigeracao/shared';

export interface UsuarioJwt {
  sub: string;
  perfil: Perfil;
  /** Cliente do login do portal (perfil cliente_portal). */
  cli?: string;
}

export const PUBLIC_KEY = 'public';
export const ROLES_KEY = 'roles';

/** Rota sem autenticação. */
export const Public = () => SetMetadata(PUBLIC_KEY, true);
/** Restringe a rota aos perfis informados. */
export const Roles = (...perfis: Perfil[]) => SetMetadata(ROLES_KEY, perfis);

export const UsuarioAtual = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): UsuarioJwt => ctx.switchToHttp().getRequest().usuario,
);
