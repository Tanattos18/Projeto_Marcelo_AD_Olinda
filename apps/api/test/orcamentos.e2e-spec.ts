import { anoAtual } from '../src/common/sequencia';
import { criarClienteCompleto, montarApp } from './helpers';

describe('Orçamentos (e2e)', () => {
  let ctx: Awaited<ReturnType<typeof montarApp>>;
  let chamadoId: string;
  let servicoId: string;
  let pecaId: string;
  const amanha = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);

  beforeAll(async () => {
    ctx = await montarApp(['admin', 'atendente', 'tecnico']);
    const { cliente, local, equipamento } = await criarClienteCompleto(ctx.prisma);
    const ch = await ctx.http
      .post('/v1/chamados')
      .set(ctx.como('atendente'))
      .send({ clienteId: cliente.id, localId: local.id, equipamentoId: equipamento.id, descricao: 'Não gela', prioridade: 'media', origem: 'telefone' })
      .expect(201);
    chamadoId = ch.body.id;
    servicoId = (await ctx.prisma.servico.create({ data: { codigo: 'S1', descricao: 'Limpeza', preco: 150.1, custo: 50 } })).id;
    pecaId = (await ctx.prisma.peca.create({ data: { codigo: 'P1', descricao: 'Capacitor', unidade: 'un', preco: 33.33, custo: 10 } })).id;
  });
  afterAll(() => ctx.app.close());

  const corpo = (extra = {}) => ({
    chamadoId,
    itens: [
      { tipo: 'servico', servicoId, qtd: 1 },
      { tipo: 'peca', pecaId, qtd: 3 },
    ],
    desconto: 10,
    validade: amanha,
    ...extra,
  });

  it('calcula totais com preço do catálogo e numera ORC-ano', async () => {
    const r = await ctx.http.post('/v1/orcamentos').set(ctx.como('atendente')).send(corpo()).expect(201);
    expect(r.body.numero).toBe(`ORC-${anoAtual()}-0001`);
    expect(r.body.subtotal).toBe('250.09'); // 150.10 + 3 × 33.33 (sem erro de float)
    expect(r.body.total).toBe('240.09');
    expect(r.body.itens[1]).toMatchObject({ descricao: 'Capacitor', precoUnit: '33.33', total: '99.99' });
  });

  it('desconto maior que subtotal → 422; item tipo peça sem pecaId → 400; técnico não cria', async () => {
    await ctx.http.post('/v1/orcamentos').set(ctx.como('atendente')).send(corpo({ desconto: 9999 })).expect(422);
    await ctx.http.post('/v1/orcamentos').set(ctx.como('atendente')).send(corpo({ itens: [{ tipo: 'peca', qtd: 1 }] })).expect(400);
    await ctx.http.post('/v1/orcamentos').set(ctx.como('tecnico')).send(corpo()).expect(403);
  });

  it('edição substitui itens; enviar; aprovar registra usuário, IP e canal; aprovado é imutável', async () => {
    const { http, como, ids } = ctx;
    const o = (await http.post('/v1/orcamentos').set(como('atendente')).send(corpo()).expect(201)).body;
    const ed = await http
      .patch(`/v1/orcamentos/${o.id}`)
      .set(como('atendente'))
      .send({ itens: [{ tipo: 'servico', servicoId, qtd: 2, precoUnit: 100 }], desconto: 0, validade: amanha })
      .expect(200);
    expect(ed.body.itens).toHaveLength(1);
    expect(ed.body.total).toBe('200');
    await http.post(`/v1/orcamentos/${o.id}/enviar`).set(como('atendente')).expect(201);
    const ap = await http.post(`/v1/orcamentos/${o.id}/aprovar`).set(como('atendente')).set('X-Forwarded-For', '177.1.2.3').expect(201);
    expect(ap.body).toMatchObject({ status: 'aprovado', aprovadoPor: ids.atendente, aprovadoIp: '177.1.2.3', aprovadoVia: 'interno' });
    await http.patch(`/v1/orcamentos/${o.id}`).set(como('atendente')).send({ itens: [{ tipo: 'servico', servicoId, qtd: 1 }], desconto: 0, validade: amanha }).expect(409);
    await http.post(`/v1/orcamentos/${o.id}/reprovar`).set(como('atendente')).send({ motivo: 'mudou de ideia' }).expect(409);
  });

  it('orçamento vencido não pode ser aprovado', async () => {
    const o = (await ctx.http.post('/v1/orcamentos').set(ctx.como('atendente')).send(corpo({ validade: '2020-01-01' })).expect(201)).body;
    const r = await ctx.http.post(`/v1/orcamentos/${o.id}/aprovar`).set(ctx.como('atendente')).expect(409);
    expect(r.body.code).toBe('ORCAMENTO_EXPIRADO');
  });

  it('PDF é gerado', async () => {
    const o = (await ctx.http.get('/v1/orcamentos').set(ctx.como('tecnico')).expect(200)).body.itens[0];
    const r = await ctx.http.get(`/v1/orcamentos/${o.id}/pdf`).set(ctx.como('tecnico')).buffer(true).expect(200);
    expect(r.headers['content-type']).toBe('application/pdf');
    expect(r.body.subarray(0, 4).toString()).toBe('%PDF');
  }, 60_000);

  it('reprovar exige motivo e encerra o chamado (RN-REF-004)', async () => {
    const { http, como } = ctx;
    const o = (await http.post('/v1/orcamentos').set(como('atendente')).send(corpo()).expect(201)).body;
    await http.post(`/v1/orcamentos/${o.id}/reprovar`).set(como('atendente')).send({ motivo: '' }).expect(400);
    await http.post(`/v1/orcamentos/${o.id}/reprovar`).set(como('atendente')).send({ motivo: 'Preço alto' }).expect(201);
    const ch = await http.get(`/v1/chamados/${chamadoId}`).set(como('atendente')).expect(200);
    expect(ch.body.status).toBe('cancelado');
    expect(ch.body.encerradoMotivo).toContain('Preço alto');
    await http.post('/v1/orcamentos').set(como('atendente')).send(corpo()).expect(409);
  });
});
