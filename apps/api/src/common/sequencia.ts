import { Prisma } from '@prisma/client';

/** Ano corrente no fuso de Goiânia (a virada de ano reinicia a numeração). */
export const anoAtual = () =>
  Number(new Intl.DateTimeFormat('en', { year: 'numeric', timeZone: 'America/Sao_Paulo' }).format(new Date()));

/**
 * Próximo número sequencial por ano (RN-REF-009), ex.: OS-2026-0001.
 * Atômico: o UPSERT trava a linha da sequência até o fim da transação, então dois pedidos simultâneos nunca repetem número.
 */
export async function proximoNumero(tx: Prisma.TransactionClient, prefixo: 'CH' | 'ORC' | 'OS'): Promise<string> {
  const ano = anoAtual();
  const [{ ultimo }] = await tx.$queryRaw<{ ultimo: number }[]>`
    INSERT INTO sequencia (tipo, ano, ultimo) VALUES (${prefixo}, ${ano}, 1)
    ON CONFLICT (tipo, ano) DO UPDATE SET ultimo = sequencia.ultimo + 1
    RETURNING ultimo`;
  return `${prefixo}-${ano}-${String(ultimo).padStart(4, '0')}`;
}
