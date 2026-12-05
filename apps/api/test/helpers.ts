import { PrismaService } from '../src/prisma/prisma.service';

/** Zera todas as tabelas do banco de teste. Trava: só roda em banco cujo nome termina em _test. */
export async function limparBanco(prisma: PrismaService) {
  if (!/_test(\?|$)/.test(process.env.DATABASE_URL ?? '')) throw new Error('e2e só roda em banco *_test');
  const tabelas = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  await prisma.$executeRawUnsafe(`TRUNCATE ${tabelas.map((t) => `"${t.tablename}"`).join(', ')} CASCADE`);
}
