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

export const PNG_1PX = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082',
  'hex',
);

let horaLivre = 6;
/** Chamado + OS com os itens dados, executada e finalizada pelo técnico. Precisa dos perfis atendente e tecnico. */
export async function osFinalizada(
  ctx: Awaited<ReturnType<typeof montarApp>>,
  clienteId: string,
  itens: { tipo: 'servico' | 'peca'; servicoId?: string; pecaId?: string; qtd: number }[],
) {
  const { http, como, prisma, ids } = ctx;
  const tecnico =
    (await prisma.tecnico.findUnique({ where: { usuarioId: ids.tecnico } })) ??
    (await prisma.tecnico.create({ data: { usuarioId: ids.tecnico, especialidades: [], custoHora: 50, comissaoPct: 10 } }));
  const amanha = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  const chamado = (await http.post('/v1/chamados').set(como('atendente')).send({ clienteId, descricao: 'Atendimento de teste', prioridade: 'media', origem: 'telefone' }).expect(201)).body;
  const os = (await http.post('/v1/os').set(como('atendente')).send({ chamadoId: chamado.id, itens }).expect(201)).body;
  const hora = String(horaLivre++).padStart(2, '0');
  await http.patch(`/v1/os/${os.id}/agendar`).set(como('atendente')).send({ tecnicoId: tecnico.id, agendadoPara: `${amanha}T${hora}:00:00-03:00`, duracaoMin: 30 }).expect(200);
  await http.post(`/v1/os/${os.id}/iniciar`).set(como('tecnico')).expect(201);
  await http.patch(`/v1/os/${os.id}/laudo`).set(como('tecnico')).send({ diagnostico: 'Diagnóstico', solucao: 'Solução' }).expect(200);
  await http.post(`/v1/os/${os.id}/assinatura`).set(como('tecnico')).field('nome', 'Cliente').attach('assinatura', PNG_1PX, { filename: 'a.png', contentType: 'image/png' }).expect(201);
  await http.post(`/v1/os/${os.id}/finalizar`).set(como('tecnico')).expect(201);
  return os.id as string;
}
