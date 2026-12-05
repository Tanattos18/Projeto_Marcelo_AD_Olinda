import { criarClienteCompleto, montarApp } from './helpers';

const PNG = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082',
  'hex',
);

describe('Estoque (e2e)', () => {
  let ctx: Awaited<ReturnType<typeof montarApp>>;
  let pecaId: string;
  let tecnicoId: string;
  let clienteId: string;
  const amanha = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  let hora = 6;

  /** OS com N unidades da peça, já em execução e com laudo + assinatura (pronta para finalizar). */
  async function osProntaParaFinalizar(qtd: number) {
    const { http, como } = ctx;
    // Cada OS num chamado novo: finalizar a última OS conclui o chamado.
    const chamadoId = (await http.post('/v1/chamados').set(como('atendente')).send({ clienteId, descricao: 'Troca de peça', prioridade: 'media', origem: 'telefone' })).body.id;
    const os = (await http.post('/v1/os').set(como('atendente')).send({ chamadoId, itens: [{ tipo: 'peca', pecaId, qtd }] }).expect(201)).body;
    await http.patch(`/v1/os/${os.id}/agendar`).set(como('atendente')).send({ tecnicoId, agendadoPara: `${amanha}T${String(hora++).padStart(2, '0')}:00:00-03:00`, duracaoMin: 30 }).expect(200);
    await http.post(`/v1/os/${os.id}/iniciar`).set(como('tecnico')).expect(201);
    await http.patch(`/v1/os/${os.id}/laudo`).set(como('tecnico')).send({ diagnostico: 'd', solucao: 's' }).expect(200);
    await http.post(`/v1/os/${os.id}/assinatura`).set(como('tecnico')).field('nome', 'Cliente').attach('assinatura', PNG, { filename: 'a.png', contentType: 'image/png' }).expect(201);
    return os.id as string;
  }
  const saldo = async () => (await ctx.prisma.peca.findUniqueOrThrow({ where: { id: pecaId } })).estoqueAtual.toString();

  beforeAll(async () => {
    ctx = await montarApp(['admin', 'gestor', 'atendente', 'tecnico', 'estoque']);
    const { prisma, ids } = ctx;
    clienteId = (await criarClienteCompleto(prisma)).cliente.id;
    pecaId = (await prisma.peca.create({ data: { codigo: 'CAP', descricao: 'Capacitor', unidade: 'un', preco: 40, custo: 15, estoqueMin: 5 } })).id;
    tecnicoId = (await prisma.tecnico.create({ data: { usuarioId: ids.tecnico, especialidades: [], custoHora: 50, comissaoPct: 10 } })).id;
  });
  afterAll(() => ctx.app.close());

  it('entrada e ajuste de inventário registram movimento com saldo; técnico não movimenta', async () => {
    const { http, como } = ctx;
    await http.post('/v1/estoque/entradas').set(como('tecnico')).send({ pecaId, qtd: 10 }).expect(403);
    const e = await http.post('/v1/estoque/entradas').set(como('estoque')).send({ pecaId, qtd: 10, motivo: 'NF 123' }).expect(201);
    expect(e.body.saldoApos).toBe('10');
    const a = await http.post('/v1/estoque/ajustes').set(como('estoque')).send({ pecaId, saldoContado: 8, motivo: 'Inventário' }).expect(201);
    expect(a.body).toMatchObject({ qtd: '-2', saldoApos: '8' });
    await http.post('/v1/estoque/ajustes').set(como('estoque')).send({ pecaId, saldoContado: 8, motivo: 'Inventário' }).expect(422);
  });

  it('finalizar OS baixa o estoque (CA-REF-003)', async () => {
    const osId = await osProntaParaFinalizar(3);
    await ctx.http.post(`/v1/os/${osId}/finalizar`).set(ctx.como('tecnico')).expect(201);
    expect(await saldo()).toBe('5');
  });

  it('sem saldo: alerta, bloqueia; gestor autoriza e aí pode ficar negativo (RN-REF-002)', async () => {
    const { http, como } = ctx;
    const osId = await osProntaParaFinalizar(7);
    const faltas = await http.get(`/v1/os/${osId}/faltas-estoque`).set(como('tecnico')).expect(200);
    expect(faltas.body).toEqual([expect.objectContaining({ necessario: '7', saldo: '5' })]);
    const r = await http.post(`/v1/os/${osId}/finalizar`).set(como('tecnico')).expect(409);
    expect(r.body.code).toBe('ESTOQUE_INSUFICIENTE');
    expect(await saldo()).toBe('5');
    await http.post(`/v1/os/${osId}/autorizar-estoque`).set(como('atendente')).expect(403);
    await http.post(`/v1/os/${osId}/autorizar-estoque`).set(como('gestor')).expect(201);
    await http.post(`/v1/os/${osId}/finalizar`).set(como('tecnico')).expect(201);
    expect(await saldo()).toBe('-2');
  });

  it('reabrir e reduzir a peça estorna só a diferença ao finalizar de novo', async () => {
    const { http, como } = ctx;
    const osId = await osProntaParaFinalizar(1);
    await http.post('/v1/estoque/entradas').set(como('estoque')).send({ pecaId, qtd: 20 }).expect(201); // saldo 18
    await http.post(`/v1/os/${osId}/finalizar`).set(como('tecnico')).expect(201); // 17
    await http.post(`/v1/os/${osId}/reabrir`).set(como('gestor')).send({ motivo: 'Peça não usada' }).expect(201);
    await http.patch(`/v1/os/${osId}/itens`).set(como('atendente')).send({ itens: [], desconto: 0 }).expect(200);
    await http.post(`/v1/os/${osId}/finalizar`).set(como('tecnico')).expect(201);
    expect(await saldo()).toBe('18');
    const movs = await http.get(`/v1/estoque/movimentacoes?pecaId=${pecaId}`).set(como('estoque')).expect(200);
    expect(movs.body.itens[0]).toMatchObject({ tipo: 'estorno_os', qtd: '1', saldoApos: '18' });
  });

  it('alerta de estoque mínimo', async () => {
    const { http, como } = ctx;
    expect((await http.get('/v1/estoque/alertas').set(como('estoque'))).body).toHaveLength(0);
    await http.post('/v1/estoque/ajustes').set(como('estoque')).send({ pecaId, saldoContado: 2, motivo: 'Perda' }).expect(201);
    const r = await http.get('/v1/estoque/alertas').set(como('estoque')).expect(200);
    expect(r.body).toEqual([expect.objectContaining({ codigo: 'CAP', estoque_atual: '2.000', estoque_min: '5.000' })]);
  });
});
