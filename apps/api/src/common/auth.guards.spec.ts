import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { JwtAuthGuard, RolesGuard } from './auth.guards';
import { hashToken, gerarToken } from './tokens';

const ctx = (headers: Record<string, string> = {}, usuario?: object) => {
  const req: Record<string, unknown> = { headers, usuario };
  return {
    getHandler: () => null,
    getClass: () => null,
    switchToHttp: () => ({ getRequest: () => req }),
    req,
  } as unknown as ExecutionContext & { req: Record<string, unknown> };
};
const reflectorCom = (valor: unknown) => ({ getAllAndOverride: () => valor }) as unknown as Reflector;

describe('RolesGuard', () => {
  it('libera rota sem @Roles', () => {
    expect(new RolesGuard(reflectorCom(undefined)).canActivate(ctx({}, { perfil: 'tecnico' }))).toBe(true);
  });
  it('libera perfil permitido', () => {
    expect(new RolesGuard(reflectorCom(['admin', 'gestor'])).canActivate(ctx({}, { perfil: 'gestor' }))).toBe(true);
  });
  it('bloqueia perfil não permitido com 403', () => {
    expect(() => new RolesGuard(reflectorCom(['admin'])).canActivate(ctx({}, { perfil: 'tecnico' }))).toThrow(
      expect.objectContaining({ status: 403 }),
    );
  });
});

describe('JwtAuthGuard', () => {
  const jwt = new JwtService({ secret: 's' });
  it('rejeita sem Bearer', () => {
    expect(() => new JwtAuthGuard(jwt, reflectorCom(false)).canActivate(ctx())).toThrow(
      expect.objectContaining({ status: 401 }),
    );
  });
  it('rejeita token assinado com outro segredo', () => {
    const token = new JwtService({ secret: 'outro' }).sign({ sub: '1', perfil: 'admin' });
    expect(() => new JwtAuthGuard(jwt, reflectorCom(false)).canActivate(ctx({ authorization: `Bearer ${token}` }))).toThrow(
      expect.objectContaining({ status: 401 }),
    );
  });
  it('aceita token válido e popula req.usuario', () => {
    const c = ctx({ authorization: `Bearer ${jwt.sign({ sub: '1', perfil: 'admin' })}` });
    expect(new JwtAuthGuard(jwt, reflectorCom(false)).canActivate(c)).toBe(true);
    expect(c.req.usuario).toMatchObject({ sub: '1', perfil: 'admin' });
  });
  it('libera rota @Public sem token', () => {
    expect(new JwtAuthGuard(jwt, reflectorCom(true)).canActivate(ctx())).toBe(true);
  });
});

describe('tokens', () => {
  it('gera token aleatório cujo hash confere', () => {
    const a = gerarToken();
    expect(a.token).not.toEqual(gerarToken().token);
    expect(hashToken(a.token)).toEqual(a.hash);
    expect(a.hash).not.toContain(a.token);
  });
});
