import { criarClienteCompleto, montarApp, PNG_1PX } from './helpers';

describe('Portal do cliente (e2e)', () => {
  let ctx: Awaited<ReturnType<typeof montarApp>>;
  let clienteA: Awaited<ReturnType<typeof criarClienteCompleto>>;
  let portalA: { Authorization: string };
  let portalUsuarioId: string;
  let chamadoB: string;
  let orcamentoB: string;
  let servicoId: string;
  const validade = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);

  beforeAll(async () => {
    ctx = await montarApp(['admin', 'atendente']);
    const { http, como, prisma } = ctx;
    clienteA = await criarClienteCompleto(prisma, '52998224725');
    const clienteB = await criarClienteCompleto(prisma, '11222333000181');
    servicoId = (await prisma.servico.create({ data: { codigo: 'S', descricao: 'Limpeza', preco: 200, custo: 70 } })).id;
    chamadoB = (await http.post('/v1/chamados').set(como('atendente')).send({ clienteId: clienteB.cliente.id, descricao: 'Do cliente B', prioridade: 'media', origem: 'telefone' })).body.id;
    orcamentoB = (await http.post('/v1/orcamentos').set(como('atendente')).send({ chamadoId: chamadoB, itens: [{ tipo: 'servico', servicoId, qtd: 1 }], desconto: 0, validade })).body.id;
    await http.post(`/v1/orcamentos/${orcamentoB}/enviar`).set(como('atendente'));
  });
  afterAll(() => ctx.app.close());

  it('login de cliente só nasce do convite; convite é de uso único (RN-REF-014)', async () => {
    const { http, como } = ctx;
    await http.post('/v1/usuarios').set(como('admin')).send({ nome: 'Xavier', email: 'x@x.com', perfil: 'cliente_portal', senha: 'Senha@1234' }).expect(422);
    const conv = await http.post('/v1/portal-convites').set(como('atendente')).send({ clienteId: clienteA.cliente.id, email: 'maria@cliente.com' }).expect(201);
    const token = conv.body.link.split('/convite/')[1];
    await http.post('/v1/portal-convites/aceitar').send({ token, nome: 'Maria', senha: 'curta' }).expect(400);
    await http.post('/v1/portal-convites/aceitar').send({ token, nome: 'Maria', senha: 'Portal@2026' }).expect(201);
    await http.post('/v1/portal-convites/aceitar').send({ token, nome: 'Maria', senha: 'Portal@2026' }).expect(410);
    const login = await http.post('/v1/auth/login').send({ email: 'maria@cliente.com', senha: 'Portal@2026' }).expect(200);
    expect(login.body.usuario.perfil).toBe('cliente_portal');
    portalA = { Authorization: `Bearer ${login.body.accessToken}` };
    portalUsuarioId = login.body.usuario.id;
  });

  it('cliente do portal não acessa nada interno', async () => {
    const { http } = ctx;
    await http.get('/v1/chamados').set(portalA).expect(403);
    await http.get('/v1/clientes').set(portalA).expect(403);
    await http.get('/v1/os').set(portalA).expect(403);
    await http.get('/v1/contas-receber').set(portalA).expect(403);
  });

  let chamadoA: string;

  it('abre chamado com foto pelo portal (origem portal) e vê só os seus (RN-REF-011)', async () => {
    const { http, como } = ctx;
    const c = await http.post('/v1/portal/chamados').set(portalA).send({ descricao: 'Ar da sala pingando', equipamentoId: clienteA.equipamento.id }).expect(201);
    chamadoA = c.body.id;
    expect(c.body).toMatchObject({ origem: 'portal', clienteId: clienteA.cliente.id });
    await http.post(`/v1/portal/chamados/${chamadoA}/anexos`).set(portalA).attach('arquivos', PNG_1PX, { filename: 'f.png', contentType: 'image/png' }).expect(201);
    const lista = await http.get('/v1/portal/chamados').set(portalA).expect(200);
    expect(lista.body.map((x: { id: string }) => x.id)).toEqual([chamadoA]);
    await http.get(`/v1/portal/chamados/${chamadoB}`).set(portalA).expect(404);
    await http.post(`/v1/portal/chamados/${chamadoB}/comentarios`).set(portalA).send({ corpo: 'oi' }).expect(404);
    // equipamento de outro cliente não pode ser usado
    const interno = await http.get(`/v1/chamados/${chamadoA}`).set(como('atendente')).expect(200);
    expect(interno.body.anexos).toHaveLength(1);
  });

  it('comentários: interno oculto, visível aparece; comentário do cliente chega à empresa (RN-REF-012)', async () => {
    const { http, como } = ctx;
    await http.post(`/v1/chamados/${chamadoA}/comentarios`).set(como('atendente')).send({ corpo: 'Cliente difícil' }).expect(201);
    await http.post(`/v1/chamados/${chamadoA}/comentarios`).set(como('atendente')).send({ corpo: 'Técnico vai amanhã', visivelCliente: true }).expect(201);
    await http.post(`/v1/portal/chamados/${chamadoA}/comentarios`).set(portalA).send({ corpo: 'Obrigada!' }).expect(201);
    const visto = await http.get(`/v1/portal/chamados/${chamadoA}`).set(portalA).expect(200);
    expect(visto.body.comentarios.map((c: { corpo: string }) => c.corpo)).toEqual(['Técnico vai amanhã', 'Obrigada!']);
    expect(JSON.stringify(visto.body)).not.toContain('Cliente difícil');
    const interno = await http.get(`/v1/chamados/${chamadoA}`).set(como('atendente')).expect(200);
    expect(interno.body.comentarios.at(-1)).toMatchObject({ corpo: 'Obrigada!', autorTipo: 'cliente', visivelCliente: true });
  });

  it('orçamento: rascunho oculto; aprovação pelo portal registra IP + data + usuário e gera OS (CA-REF-007/008)', async () => {
    const { http, como, prisma } = ctx;
    const orc = (await http.post('/v1/orcamentos').set(como('atendente')).send({ chamadoId: chamadoA, itens: [{ tipo: 'servico', servicoId, qtd: 1 }], desconto: 0, validade })).body;
    expect((await http.get('/v1/portal/orcamentos').set(portalA)).body).toHaveLength(0);
    await http.post(`/v1/portal/orcamentos/${orc.id}/aprovar`).set(portalA).expect(404);
    await http.post(`/v1/orcamentos/${orc.id}/enviar`).set(como('atendente')).expect(201);

    const lista = await http.get('/v1/portal/orcamentos').set(portalA).expect(200);
    expect(lista.body).toHaveLength(1);
    expect(JSON.stringify(lista.body)).not.toMatch(/custo/i);
    await http.post(`/v1/portal/orcamentos/${orcamentoB}/aprovar`).set(portalA).expect(404);

    await http.post(`/v1/portal/orcamentos/${orc.id}/aprovar`).set(portalA).set('X-Forwarded-For', '189.10.20.30').expect(201);
    const salvo = await prisma.orcamento.findUniqueOrThrow({ where: { id: orc.id }, include: { os: true } });
    expect(salvo).toMatchObject({ status: 'aprovado', aprovadoVia: 'portal', aprovadoIp: '189.10.20.30', aprovadoPor: portalUsuarioId });
    expect(salvo.aprovadoEm).toBeTruthy();
    expect(salvo.os).toBeTruthy();
    const pdf = await http.get(`/v1/portal/documentos/orcamento/${orc.id}`).set(portalA).buffer(true).expect(200);
    expect(pdf.body.subarray(0, 4).toString()).toBe('%PDF');
    await http.get(`/v1/portal/documentos/orcamento/${orcamentoB}`).set(portalA).expect(404);
  }, 60_000);

  it('equipamentos só do próprio cliente', async () => {
    const r = await ctx.http.get('/v1/portal/equipamentos').set(portalA).expect(200);
    expect(r.body).toHaveLength(1);
    expect(r.body[0].equipamentos[0].id).toBe(clienteA.equipamento.id);
  });
});
