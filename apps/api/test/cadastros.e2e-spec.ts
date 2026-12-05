import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule, configurarApp } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { hashSenha } from '../src/auth/auth.service';
import { limparBanco } from './helpers';

const SENHA = 'Senha@1234';
const ENDERECO = { logradouro: 'Rua 1', numero: '10', bairro: 'Setor Bueno', cidade: 'Goiânia', uf: 'go', cep: '74.215-010' };

describe('Cadastros (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let http: ReturnType<typeof request>;
  const tokens: Record<string, string> = {};
  const como = (perfil: string) => ({ Authorization: `Bearer ${tokens[perfil]}` });

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    configurarApp(app);
    await app.init();
    http = request(app.getHttpServer());
    prisma = app.get(PrismaService);
    await limparBanco(prisma);

    const senhaHash = await hashSenha(SENHA);
    for (const perfil of ['admin', 'atendente', 'tecnico', 'estoque'] as const) {
      await prisma.usuario.create({ data: { nome: perfil, email: `${perfil}@t.local`, perfil, senhaHash } });
      const r = await http.post('/v1/auth/login').send({ email: `${perfil}@t.local`, senha: SENHA }).expect(200);
      tokens[perfil] = r.body.accessToken;
    }
  });

  afterAll(() => app.close());

  describe('clientes', () => {
    let clienteId: string;

    it('atendente cria cliente PF; CPF/CEP normalizados, consentimento datado, auditado', async () => {
      const r = await http
        .post('/v1/clientes')
        .set(como('atendente'))
        .send({ nome: 'Maria Souza', cpfCnpj: '529.982.247-25', enderecoJson: ENDERECO, consentimentoComunicacao: true })
        .expect(201);
      clienteId = r.body.id;
      expect(r.body.cpfCnpj).toBe('52998224725');
      expect(r.body.tipo).toBe('PF');
      expect(r.body.enderecoJson).toMatchObject({ cep: '74215010', uf: 'GO' });
      expect(r.body.consentimentoEm).toBeTruthy();
      expect(await prisma.auditLog.count({ where: { entidade: 'cliente', entidadeId: clienteId, acao: 'criado' } })).toBe(1);
    });

    it('CPF inválido → 400; CPF repetido → 409', async () => {
      const base = { nome: 'Outro Cliente', enderecoJson: ENDERECO };
      const r = await http.post('/v1/clientes').set(como('atendente')).send({ ...base, cpfCnpj: '529.982.247-24' }).expect(400);
      expect(r.body.details).toEqual(expect.arrayContaining([expect.objectContaining({ campo: 'cpfCnpj' })]));
      await http.post('/v1/clientes').set(como('atendente')).send({ ...base, cpfCnpj: '52998224725' }).expect(409);
    });

    it('técnico lê mas não cria', async () => {
      await http.get('/v1/clientes').set(como('tecnico')).expect(200);
      await http
        .post('/v1/clientes')
        .set(como('tecnico'))
        .send({ nome: 'Empresa Y', cpfCnpj: '11222333000181', enderecoJson: ENDERECO })
        .expect(403);
    });

    it('listagem mascara CPF e busca por nome ou documento; detalhe traz completo', async () => {
      const porNome = await http.get('/v1/clientes?q=maria').set(como('atendente')).expect(200);
      expect(porNome.body.total).toBe(1);
      expect(porNome.body.itens[0].cpfCnpj).toBe('***.982.247-**');
      const porDoc = await http.get('/v1/clientes?q=529.982').set(como('atendente')).expect(200);
      expect(porDoc.body.total).toBe(1);
      const det = await http.get(`/v1/clientes/${clienteId}`).set(como('atendente')).expect(200);
      expect(det.body.cpfCnpj).toBe('52998224725');
    });

    it('local e equipamento ficam aninhados no detalhe do cliente', async () => {
      const local = await http
        .post(`/v1/clientes/${clienteId}/locais`)
        .set(como('atendente'))
        .send({ apelido: 'Casa', enderecoJson: ENDERECO, acesso: 'Portaria 24h' })
        .expect(201);
      await http
        .post(`/v1/locais/${local.body.id}/equipamentos`)
        .set(como('atendente'))
        .send({ tipo: 'Split hi-wall', marca: 'LG', capacidade: '12000 BTU', garantiaFim: '2027-06-30' })
        .expect(201);
      const det = await http.get(`/v1/clientes/${clienteId}`).set(como('tecnico')).expect(200);
      expect(det.body.locais[0]).toMatchObject({ apelido: 'Casa', equipamentos: [{ marca: 'LG', capacidade: '12000 BTU' }] });
    });

    it('inativar some da listagem padrão e é auditado como inativado', async () => {
      await http.patch(`/v1/clientes/${clienteId}`).set(como('atendente')).send({ ativo: false }).expect(200);
      expect((await http.get('/v1/clientes').set(como('atendente'))).body.total).toBe(0);
      expect((await http.get('/v1/clientes?situacao=inativos').set(como('atendente'))).body.total).toBe(1);
      expect(await prisma.auditLog.count({ where: { entidadeId: clienteId, acao: 'inativado' } })).toBe(1);
    });
  });

  describe('catálogo', () => {
    it('serviço: só admin/gestor criam; código único', async () => {
      const s = { codigo: 'INST-01', descricao: 'Instalação split até 12k', preco: 450, custo: 150 };
      await http.post('/v1/servicos').set(como('atendente')).send(s).expect(403);
      const r = await http.post('/v1/servicos').set(como('admin')).send(s).expect(201);
      expect(r.body.preco).toBe('450');
      await http.post('/v1/servicos').set(como('admin')).send(s).expect(409);
    });

    it('peça: estoquista cria; estoqueAtual não é editável; preço negativo → 400', async () => {
      const p = { codigo: 'CAP-35', descricao: 'Capacitor 35uF', unidade: 'un', preco: 40, custo: 18.5, estoqueMin: 5 };
      const r = await http.post('/v1/pecas').set(como('estoque')).send(p).expect(201);
      expect(r.body.estoqueAtual).toBe('0');
      await http.patch(`/v1/pecas/${r.body.id}`).set(como('estoque')).send({ estoqueAtual: 999 }).expect(400);
      await http.post('/v1/pecas').set(como('estoque')).send({ ...p, codigo: 'X', preco: -1 }).expect(400);
      const lista = await http.get('/v1/pecas?q=capacitor').set(como('tecnico')).expect(200);
      expect(lista.body.total).toBe(1);
    });
  });

  describe('técnicos', () => {
    it('só usuário com perfil técnico vira técnico, uma vez', async () => {
      const tec = await prisma.usuario.findUniqueOrThrow({ where: { email: 'tecnico@t.local' } });
      const atd = await prisma.usuario.findUniqueOrThrow({ where: { email: 'atendente@t.local' } });
      const corpo = { especialidades: ['Split', ' VRF ', 'Split', ''], custoHora: 60, comissaoPct: 10 };

      const disp = await http.get('/v1/tecnicos/usuarios-disponiveis').set(como('admin')).expect(200);
      expect(disp.body.map((u: { id: string }) => u.id)).toEqual([tec.id]);

      await http.post('/v1/tecnicos').set(como('admin')).send({ ...corpo, usuarioId: atd.id }).expect(422);
      const r = await http.post('/v1/tecnicos').set(como('admin')).send({ ...corpo, usuarioId: tec.id }).expect(201);
      expect(r.body.especialidades).toEqual(['Split', 'VRF']);
      expect(r.body.usuario.nome).toBe('tecnico');
      await http.post('/v1/tecnicos').set(como('admin')).send({ ...corpo, usuarioId: tec.id }).expect(409);
      await http.patch(`/v1/tecnicos/${r.body.id}`).set(como('admin')).send({ comissaoPct: 150 }).expect(400);
    });
  });
});
