import { AsyncLocalStorage } from 'node:async_hooks';
import type { NextFunction, Request, Response } from 'express';

interface Contexto {
  ip?: string;
  usuarioId?: string;
}

const als = new AsyncLocalStorage<Contexto>();

/** Middleware de auditoria: abre um contexto por request (IP agora, usuário quando o guard autenticar). */
export function requestContextMiddleware(req: Request, _res: Response, next: NextFunction) {
  als.run({ ip: req.ip }, next);
}

export const requestContext = {
  get: (): Contexto => als.getStore() ?? {},
  setUsuario(id: string) {
    const s = als.getStore();
    if (s) s.usuarioId = id;
  },
};
