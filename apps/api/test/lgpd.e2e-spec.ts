import { criarClienteCompleto, montarApp } from './helpers';

describe('LGPD, health e segurança (e2e)', () => {
  let ctx: Awaited<ReturnType<typeof montarApp>>;
  let clienteId: string;

  beforeAll(async () => {
    ctx = await montarApp(['admin', 'gestor', 'atendente']);
    const { http, como, prisma } = ctx;
    clienteId = (await criarClienteCompleto(prisma)).cliente.id;
    await prisma.cliente.update({ where: { id: clienteId }, data: { email: 'maria@x.com', consentimentoComunicacao: true } });
    await http.post('/v1/chamados').set(como('atendente')).send({ clienteId, descricao: 'Chamado antigo', prioridade: 'baixa', origem: 'telefone' }).expect(201);
    const conv = await http.post('/v1/portal-convites').set(como('atendente')).send({ clienteId, email: 'maria@x.com' });
    await http.post('/v1/portal-convites/aceitar').send({ token: conv.body.link.split('/convite/')[1], nome: 'Maria', senha: 'Portal@2026' }).expect(201);
  });
  afterAll(() => ctx.app.close());

  it('health check público com cabeçalhos de segurança', async () => {
    const r = await ctx.http.get('/v1/health').expect(200);
    expect(r.body.status).toBe('ok');
    expect(r.headers['x-content-type-options']).toBe('nosniff');
    expect(r.headers['x-powered-by']).toBeUndefined();
  });

  it('exportação dos dados do titular (só gestão)', async () => {
    const { http, como } = ctx;
    await http.get(`/v1/clientes/${clienteId}/lgpd/exportar`).set(como('atendente')).expect(403);
    const r = await http.get(`/v1/clientes/${clienteId}/lgpd/exportar`).set(como('gestor')).expect(200);
    expect(r.body.cliente).toMatchObject({ cpfCnpj: '52998224725', email: 'maria@x.com' });
    expect(r.body.cliente.chamados).toHaveLength(1);
    expect(r.body.cliente.usuarios[0].email).toBe('maria@x.com');
  });

  it('anonimização exige confirmação; apaga identificação e contatos, mantém histórico, bloqueia o portal', async () => {
    const { http, como, prisma } = ctx;
    await http.post(`/v1/clientes/${clienteId}/lgpd/anonimizar`).set(como('gestor')).send({ confirmacao: 'ANONIMIZAX', motivo: 'Pedido do titular' }).expect(400);
    await http.post(`/v1/clientes/${clienteId}/lgpd/anonimizar`).set(como('gestor')).send({ confirmacao: 'ANONIMIZAR', motivo: 'Pedido do titular' }).expect(201);
    const c = await prisma.cliente.findUniqueOrThrow({ where: { id: clienteId }, include: { chamados: true } });
    expect(c).toMatchObject({ nome: 'Cliente anonimizado', email: null, telefone: null, ativo: false, consentimentoComunicacao: false });
    expect(c.cpfCnpj).not.toBe('52998224725');
    expect(c.enderecoJson).toMatchObject({ logradouro: '-', cidade: 'Goiânia' });
    expect(c.chamados).toHaveLength(1);
    await http.post('/v1/auth/login').send({ email: 'maria@x.com', senha: 'Portal@2026' }).expect(401);
    const log = await prisma.auditLog.findFirstOrThrow({ where: { entidadeId: clienteId, acao: 'lgpd_anonimizado' } });
    expect(JSON.stringify(log.dadosDepois)).not.toContain('maria');
  });
});
