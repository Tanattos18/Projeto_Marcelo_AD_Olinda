import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { Perfil } from '@refrigeracao/shared';
import { AppModule, configurarApp } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { hashSenha } from '../src/auth/auth.service';

export const SENHA = 'Senha@1234';
export const ENDERECO = { logradouro: 'Rua 1', numero: '10', bairro: 'Setor Bueno', cidade: 'Goiânia', uf: 'GO', cep: '74215010' };

/** Zera todas as tabelas do banco de teste. Trava: só roda em banco cujo nome termina em _test. */
export async function limparBanco(prisma: PrismaService) {
  if (!/_test(\?|$)/.test(process.env.DATABASE_URL ?? '')) throw new Error('e2e só roda em banco *_test');
  const tabelas = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  await prisma.$executeRawUnsafe(`TRUNCATE ${tabelas.map((t) => `"${t.tablename}"`).join(', ')} CASCADE`);
}

/** Sobe a API com banco limpo e um usuário logado por perfil pedido. `como(perfil)` dá o header de auth. */
export async function montarApp(perfis: Perfil[]) {
  const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app: INestApplication = mod.createNestApplication();
  configurarApp(app);
  await app.init();
  const http = request(app.getHttpServer());
  const prisma = app.get(PrismaService);
  await limparBanco(prisma);
  await prisma.empresaConfig.create({
    data: { id: 1, razaoSocial: 'Empresa Teste LTDA', nomeFantasia: 'Empresa Teste', cnpj: '11222333000181', enderecoJson: ENDERECO },
  });

  const senhaHash = await hashSenha(SENHA);
  const tokens: Record<string, string> = {};
  const ids: Record<string, string> = {};
  for (const perfil of perfis) {
    const u = await prisma.usuario.create({ data: { nome: perfil, email: `${perfil}@t.local`, perfil, senhaHash } });
    ids[perfil] = u.id;
    tokens[perfil] = (await http.post('/v1/auth/login').send({ email: u.email, senha: SENHA }).expect(200)).body.accessToken;
  }
  const como = (perfil: Perfil) => ({ Authorization: `Bearer ${tokens[perfil]}` });
  return { app, http, prisma, como, ids };
}

/** Cliente com um local e um equipamento, pronto para abrir chamado. */
export async function criarClienteCompleto(prisma: PrismaService, cpfCnpj = '52998224725') {
  const cliente = await prisma.cliente.create({
    data: { tipo: 'PF', nome: 'Cliente Teste', cpfCnpj, enderecoJson: ENDERECO, telefone: '62999990000' },
  });
  const local = await prisma.local.create({ data: { clienteId: cliente.id, apelido: 'Casa', enderecoJson: ENDERECO } });
  const equipamento = await prisma.equipamento.create({ data: { localId: local.id, tipo: 'Split' } });
  return { cliente, local, equipamento };
}
