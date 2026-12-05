import { Global, Injectable, Module } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { requestContext } from '../common/request-context';

interface Registro {
  entidade: string;
  entidadeId?: string | null;
  acao: string;
  dadosAntes?: unknown;
  dadosDepois?: unknown;
  /** Por padrão vem do contexto da request. */
  usuarioId?: string | null;
}

/** Campos que nunca vão para o audit_log. */
const OCULTOS = new Set(['senhaHash', 'tokenHash']);
const limpar = (d: unknown) =>
  d == null
    ? Prisma.DbNull
    : (JSON.parse(JSON.stringify(d, (k, v) => (OCULTOS.has(k) ? undefined : v))) as Prisma.InputJsonValue);

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  /** Aceita o client de uma transação para gravar junto com a alteração. */
  async log(r: Registro, tx: Prisma.TransactionClient = this.prisma) {
    const ctx = requestContext.get();
    await tx.auditLog.create({
      data: {
        entidade: r.entidade,
        entidadeId: r.entidadeId ?? null,
        acao: r.acao,
        usuarioId: r.usuarioId !== undefined ? r.usuarioId : (ctx.usuarioId ?? null),
        dadosAntes: limpar(r.dadosAntes),
        dadosDepois: limpar(r.dadosDepois),
        ip: ctx.ip ?? null,
      },
    });
  }
}

@Global()
@Module({ providers: [AuditService], exports: [AuditService] })
export class AuditModule {}
