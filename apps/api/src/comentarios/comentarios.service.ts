import { Global, Injectable, Module } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export type EntidadeComentario = 'chamado' | 'os';

/** Comentários de chamado/OS (RN-REF-012). Cliente só enxerga os marcados como visíveis. */
@Injectable()
export class ComentariosService {
  constructor(private readonly prisma: PrismaService) {}

  async listar(entidade: EntidadeComentario, entidadeId: string, somenteVisiveis = false) {
    const comentarios = await this.prisma.comentario.findMany({
      where: { entidade, entidadeId, ...(somenteVisiveis && { visivelCliente: true }) },
      orderBy: { criadoEm: 'asc' },
    });
    const autores = await this.prisma.usuario.findMany({
      where: { id: { in: [...new Set(comentarios.map((c) => c.autorId))] } },
      select: { id: true, nome: true },
    });
    const nome = new Map(autores.map((a) => [a.id, a.nome]));
    return comentarios.map((c) => ({ ...c, autorNome: nome.get(c.autorId) ?? '—' }));
  }

  criar(
    d: { entidade: EntidadeComentario; entidadeId: string; autorId: string; corpo: string; cliente: boolean; visivelCliente?: boolean },
    tx: Prisma.TransactionClient = this.prisma,
  ) {
    return tx.comentario.create({
      data: {
        entidade: d.entidade,
        entidadeId: d.entidadeId,
        autorId: d.autorId,
        corpo: d.corpo,
        autorTipo: d.cliente ? 'cliente' : 'interno',
        // Comentário do cliente sempre visível à empresa e ao próprio cliente.
        visivelCliente: d.cliente ? true : !!d.visivelCliente,
      },
    });
  }
}

@Global()
@Module({ providers: [ComentariosService], exports: [ComentariosService] })
export class ComentariosModule {}
