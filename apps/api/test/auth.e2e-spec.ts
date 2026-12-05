import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule, configurarApp } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { MailService, hashSenha } from '../src/auth/auth.service';

const SENHA = 'Senha@1234';
const mail = { links: [] as string[], enviarRecuperacao: async (_e: string, link: string) => void mail.links.push(link) };

describe('Auth / RBAC / Auditoria (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let http: ReturnType<typeof request>;

  const login = (email: string, senha = SENHA) => http.post('/v1/auth/login').send({ email, senha });
  const tokenDe = async (email: string) => (await login(email).expect(200)).body.accessToken as string;

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(MailService)
      .useValue(mail)
      .compile();
    app = mod.createNestApplication();
    configurarApp(app);
    await app.init();
    http = request(app.getHttpServer());
    prisma = app.get(PrismaService);

    // Trava de segurança: só limpa banco cujo nome termina em _test.
    if (!/_test(\?|$)/.test(process.env.DATABASE_URL ?? '')) throw new Error('e2e só roda em banco *_test');
    await prisma.$executeRawUnsafe(
      'TRUNCATE usuario, refresh_token, senha_reset_token, audit_log, empresa_config, portal_convite CASCADE',
    );

    const senhaHash = await hashSenha(SENHA);
    await prisma.usuario.createMany({
      data: [
        { nome: 'Admin', email: 'admin@t.local', perfil: 'admin', senhaHash },
        { nome: 'Técnico', email: 'tec@t.local', perfil: 'tecnico', senhaHash },
        { nome: 'Inativo', email: 'inativo@t.local', perfil: 'gestor', senhaHash, ativo: false },
      ],
    });
  });

  afterAll(() => app.close());

  describe('login', () => {
    it('retorna tokens e usuário sem senha_hash', async () => {
      const r = await login('ADMIN@t.local').expect(200);
      expect(r.body).toMatchObject({ usuario: { email: 'admin@t.local', perfil: 'admin' } });
      expect(r.body.accessToken).toBeTruthy();
      expect(r.body.refreshToken).toBeTruthy();
      expect(JSON.stringify(r.body)).not.toContain('senha');
    });

    it('senha errada → 401 no formato { code, message } e registra login_falha', async () => {
      const r = await login('admin@t.local', 'errada').expect(401);
      expect(r.body).toEqual({ code: 'INVALID_CREDENTIALS', message: expect.any(String) });
      expect(await prisma.auditLog.count({ where: { acao: 'login_falha' } })).toBeGreaterThan(0);
    });

    it('usuário inativo não entra', () => login('inativo@t.local').expect(401));

    it('payload inválido → 400 VALIDATION_ERROR com details', async () => {
      const r = await http.post('/v1/auth/login').send({ email: 'x' }).expect(400);
      expect(r.body.code).toBe('VALIDATION_ERROR');
      expect(r.body.details).toEqual(expect.arrayContaining([expect.objectContaining({ campo: 'email' })]));
    });
  });

  describe('sessão', () => {
    it('/me exige token', async () => {
      expect((await http.get('/v1/auth/me').expect(401)).body.code).toBe('UNAUTHORIZED');
      const t = await tokenDe('tec@t.local');
      const r = await http.get('/v1/auth/me').set('Authorization', `Bearer ${t}`).expect(200);
      expect(r.body.perfil).toBe('tecnico');
    });

    it('refresh rotaciona; reuso do token antigo revoga a família', async () => {
      const r1 = (await login('tec@t.local').expect(200)).body;
      const r2 = (await http.post('/v1/auth/refresh').send({ refreshToken: r1.refreshToken }).expect(200)).body;
      expect(r2.refreshToken).not.toBe(r1.refreshToken);

      const reuso = await http.post('/v1/auth/refresh').send({ refreshToken: r1.refreshToken }).expect(401);
      expect(reuso.body.code).toBe('TOKEN_REUSED');
      // O token novo também morreu junto com a família.
      await http.post('/v1/auth/refresh').send({ refreshToken: r2.refreshToken }).expect(401);
    });

    it('logout invalida o refresh token', async () => {
      const r = (await login('tec@t.local').expect(200)).body;
      await http.post('/v1/auth/logout').send({ refreshToken: r.refreshToken }).expect(204);
      await http.post('/v1/auth/refresh').send({ refreshToken: r.refreshToken }).expect(401);
    });
  });

  describe('recuperação de senha', () => {
    it('e-mail inexistente responde igual (204) e não envia nada', async () => {
      mail.links = [];
      await http.post('/v1/auth/esqueci-senha').send({ email: 'ninguem@t.local' }).expect(204);
      expect(mail.links).toHaveLength(0);
    });

    it('fluxo completo: link → nova senha → login; link é de uso único e derruba sessões', async () => {
      const sessao = (await login('tec@t.local').expect(200)).body;
      mail.links = [];
      await http.post('/v1/auth/esqueci-senha').send({ email: 'tec@t.local' }).expect(204);
      const token = new URL(mail.links[0]).searchParams.get('token');

      await http.post('/v1/auth/redefinir-senha').send({ token, novaSenha: 'curta' }).expect(400);
      await http.post('/v1/auth/redefinir-senha').send({ token, novaSenha: 'NovaSenha@99' }).expect(204);
      await http.post('/v1/auth/redefinir-senha').send({ token, novaSenha: 'Outra@9999' }).expect(400);

      await login('tec@t.local').expect(401);
      await login('tec@t.local', 'NovaSenha@99').expect(200);
      await http.post('/v1/auth/refresh').send({ refreshToken: sessao.refreshToken }).expect(401);

      // volta a senha padrão para os demais testes
      await prisma.usuario.update({ where: { email: 'tec@t.local' }, data: { senhaHash: await hashSenha(SENHA) } });
    });
  });

  describe('RBAC + auditoria', () => {
    it('técnico não acessa /usuarios; admin acessa', async () => {
      const tec = await tokenDe('tec@t.local');
      expect((await http.get('/v1/usuarios').set('Authorization', `Bearer ${tec}`).expect(403)).body.code).toBe('FORBIDDEN');
      const adm = await tokenDe('admin@t.local');
      const r = await http.get('/v1/usuarios').set('Authorization', `Bearer ${adm}`).expect(200);
      expect(r.body.length).toBeGreaterThanOrEqual(3);
    });

    it('mudança de perfil grava audit_log com antes/depois, usuário e IP, sem senha', async () => {
      const adm = await tokenDe('admin@t.local');
      const admin = await prisma.usuario.findUniqueOrThrow({ where: { email: 'admin@t.local' } });
      const novo = await http
        .post('/v1/usuarios')
        .set('Authorization', `Bearer ${adm}`)
        .send({ nome: 'Fulano', email: 'fulano@t.local', perfil: 'atendente', senha: 'Fulano@123' })
        .expect(201);
      await http
        .patch(`/v1/usuarios/${novo.body.id}`)
        .set('Authorization', `Bearer ${adm}`)
        .set('X-Forwarded-For', '200.1.2.3')
        .send({ perfil: 'gestor' })
        .expect(200);

      const log = await prisma.auditLog.findFirstOrThrow({ where: { entidadeId: novo.body.id, acao: 'perfil_alterado' } });
      expect(log.usuarioId).toBe(admin.id);
      expect(log.ip).toBe('200.1.2.3');
      expect(log.dadosAntes).toMatchObject({ perfil: 'atendente' });
      expect(log.dadosDepois).toMatchObject({ perfil: 'gestor' });
      expect(JSON.stringify([log.dadosAntes, log.dadosDepois])).not.toContain('senha');
    });

    it('e-mail duplicado → 409 CONFLICT', async () => {
      const adm = await tokenDe('admin@t.local');
      const r = await http
        .post('/v1/usuarios')
        .set('Authorization', `Bearer ${adm}`)
        .send({ nome: 'Dup', email: 'tec@t.local', perfil: 'tecnico', senha: 'Dup@12345' })
        .expect(409);
      expect(r.body.code).toBe('CONFLICT');
    });

    it('admin não pode se desativar', async () => {
      const adm = await tokenDe('admin@t.local');
      const admin = await prisma.usuario.findUniqueOrThrow({ where: { email: 'admin@t.local' } });
      await http.patch(`/v1/usuarios/${admin.id}`).set('Authorization', `Bearer ${adm}`).send({ ativo: false }).expect(422);
    });

    it('empresa_config: todos leem, só admin altera (auditado)', async () => {
      const tec = await tokenDe('tec@t.local');
      const adm = await tokenDe('admin@t.local');
      const cfg = {
        razaoSocial: 'Teste LTDA',
        nomeFantasia: 'Teste',
        cnpj: '12345678000199',
        enderecoJson: { logradouro: 'R', numero: '1', bairro: 'B', cidade: 'Goiânia', uf: 'GO', cep: '74000000' },
      };
      await http.put('/v1/empresa-config').set('Authorization', `Bearer ${tec}`).send(cfg).expect(403);
      await http.put('/v1/empresa-config').set('Authorization', `Bearer ${adm}`).send(cfg).expect(200);
      const r = await http.get('/v1/empresa-config').set('Authorization', `Bearer ${tec}`).expect(200);
      expect(r.body.nomeFantasia).toBe('Teste');
      expect(await prisma.auditLog.count({ where: { entidade: 'empresa_config' } })).toBe(1);
    });
  });

  describe('convite do portal (esqueleto)', () => {
    it('gera link de uso único válido por 7 dias; token inválido → 410', async () => {
      const adm = await tokenDe('admin@t.local');
      const r = await http
        .post('/v1/portal-convites')
        .set('Authorization', `Bearer ${adm}`)
        .send({ clienteId: '00000000-0000-4000-8000-000000000001', email: 'Cliente@x.com' })
        .expect(201);
      const dias = (new Date(r.body.expiraEm).getTime() - Date.now()) / 86_400_000;
      expect(dias).toBeGreaterThan(6.9);
      expect(dias).toBeLessThanOrEqual(7);

      const token = r.body.link.split('/convite/')[1];
      const v = await http.get(`/v1/portal-convites/validar/${token}`).expect(200);
      expect(v.body.email).toBe('cliente@x.com');
      await http.get('/v1/portal-convites/validar/token-falso').expect(410);
    });

    it('técnico não gera convite', async () => {
      const tec = await tokenDe('tec@t.local');
      await http
        .post('/v1/portal-convites')
        .set('Authorization', `Bearer ${tec}`)
        .send({ clienteId: '00000000-0000-4000-8000-000000000001', email: 'c@x.com' })
        .expect(403);
    });
  });
});
