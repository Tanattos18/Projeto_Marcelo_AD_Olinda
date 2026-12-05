import { criarClienteCompleto, montarApp } from './helpers';

const PNG = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082',
  'hex',
);

describe('Financeiro (e2e)', () => {
  let ctx: Awaited<ReturnType<typeof montarApp>>;
  let osId: string;
  let tecnicoUsuarioId: string;
  const amanha = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);

  beforeAll(async () => {
    ctx = await montarApp(['admin', 'gestor', 'atendente', 'tecnico', 'financeiro']);
    const { http, como, prisma, ids } = ctx;
    tecnicoUsuarioId = ids.tecnico;
    const { cliente } = await criarClienteCompleto(prisma);
    const servico = await prisma.servico.create({ data: { codigo: 'S', descricao: 'Serviço', preco: 400, custo: 100 } });
    const peca = await prisma.peca.create({ data: { codigo: 'P', descricao: 'Peça', unidade: 'un', preco: 100, custo: 40, estoqueAtual: 10 } });
    const tecnico = await prisma.tecnico.create({ data: { usuarioId: ids.tecnico, especialidades: [], custoHora: 50, comissaoPct: 10 } });
    const ch = await http.post('/v1/chamados').set(como('atendente')).send({ clienteId: cliente.id, descricao: 'Revisão geral', prioridade: 'media', origem: 'telefone' });
    if (!ch.body.id) throw new Error(JSON.stringify(ch.body));
    const chamadoId = ch.body.id;
    const orc = (
      await http
        .post('/v1/orcamentos')
        .set(como('atendente'))
        .send({ chamadoId, itens: [{ tipo: 'servico', servicoId: servico.id, qtd: 1 }, { tipo: 'peca', pecaId: peca.id, qtd: 1 }], desconto: 50, validade: amanha })
    ).body;
    const ap = await http.post(`/v1/orcamentos/${orc.id}/aprovar`).set(como("atendente"));
    if (!ap.body.gerado) throw new Error(JSON.stringify([orc, ap.body]));
    osId = ap.body.gerado.id;
    await http.patch(`/v1/os/${osId}/agendar`).set(como('atendente')).send({ tecnicoId: tecnico.id, agendadoPara: `${amanha}T08:00:00-03:00` }).expect(200);
    await http.post(`/v1/os/${osId}/iniciar`).set(como('tecnico')).expect(201);
  });
  afterAll(() => ctx.app.close());

  it('só fatura OS finalizada', async () => {
    await ctx.http.post(`/v1/os/${osId}/faturar`).set(ctx.como('financeiro')).send({ parcelas: 2, primeiroVencimento: amanha }).expect(409);
    const { http, como } = ctx;
    await http.patch(`/v1/os/${osId}/laudo`).set(como('tecnico')).send({ diagnostico: 'd', solucao: 's' });
    await http.post(`/v1/os/${osId}/assinatura`).set(como('tecnico')).field('nome', 'Cliente').attach('assinatura', PNG, { filename: 'a.png', contentType: 'image/png' });
    await http.post(`/v1/os/${osId}/finalizar`).set(como('tecnico')).expect(201);
  });

  it('fatura em parcelas que somam o total da OS (serviços + peças − desconto); não fatura duas vezes', async () => {
    const { http, como } = ctx;
    await http.post(`/v1/os/${osId}/faturar`).set(como('tecnico')).send({ parcelas: 2, primeiroVencimento: amanha }).expect(403);
    const r = await http.post(`/v1/os/${osId}/faturar`).set(como('financeiro')).send({ parcelas: 2, primeiroVencimento: '2026-12-10' }).expect(201);
    expect(r.body.map((c: { valor: string; vencimento: string }) => [c.valor, c.vencimento.slice(0, 10)])).toEqual([
      ['225', '2026-12-10'],
      ['225', '2027-01-09'],
    ]);
    await http.post(`/v1/os/${osId}/faturar`).set(como('financeiro')).send({ parcelas: 1, primeiroVencimento: amanha }).expect(409);
  });

  it('baixa gera comissão no mês do pagamento; relatório bate com as parcelas baixadas (CA-REF-006)', async () => {
    const { http, como } = ctx;
    const contas = (await http.get(`/v1/contas-receber?osId=${osId}`).set(como('financeiro'))).body.itens;
    await http.post(`/v1/contas-receber/${contas[0].id}/baixar`).set(como('financeiro')).send({ pagoEm: '2026-12-15', formaPagamento: 'pix' }).expect(201);
    await http.post(`/v1/contas-receber/${contas[0].id}/baixar`).set(como('financeiro')).send({ pagoEm: '2026-12-15', formaPagamento: 'pix' }).expect(409);
    await http.post(`/v1/contas-receber/${contas[1].id}/baixar`).set(como('financeiro')).send({ pagoEm: '2027-01-05', formaPagamento: 'boleto' }).expect(201);

    const dez = (await http.get('/v1/comissoes?mes=2026-12').set(como('financeiro')).expect(200)).body;
    expect(dez.parcelasBaixadas).toEqual({ quantidade: 1, valor: '225' });
    expect(dez.porTecnico).toEqual([expect.objectContaining({ usuarioId: tecnicoUsuarioId, base: '225', valor: '22.5' })]);
    expect(dez.totalComissoes).toBe('22.5'); // 10% de 225 baixados no mês
    const jan = (await http.get('/v1/comissoes?mes=2027-01').set(como('financeiro'))).body;
    expect(jan.totalComissoes).toBe('22.5');
  });

  it('técnico vê só as próprias comissões; pagar comissão; estorno bloqueado se a comissão já foi paga', async () => {
    const { http, como } = ctx;
    const minhas = (await http.get('/v1/comissoes?mes=2026-12').set(como('tecnico')).expect(200)).body;
    expect(minhas.comissoes).toHaveLength(1);
    await http.post('/v1/comissoes/pagar').set(como('tecnico')).send({ ids: [minhas.comissoes[0].id] }).expect(403);
    await http.post('/v1/comissoes/pagar').set(como('financeiro')).send({ ids: [minhas.comissoes[0].id] }).expect(201);
    const conta = minhas.comissoes[0].contaReceberId;
    const r = await http.post(`/v1/contas-receber/${conta}/estornar`).set(como('gestor')).send({ motivo: 'Pix devolvido' }).expect(409);
    expect(r.body.code).toBe('COMISSAO_PAGA');
  });

  it('estorno de baixa (gestor) reabre a parcela e remove a comissão pendente', async () => {
    const { http, como, prisma } = ctx;
    const jan = (await http.get('/v1/comissoes?mes=2027-01').set(como('financeiro'))).body;
    const conta = jan.comissoes[0].contaReceberId;
    await http.post(`/v1/contas-receber/${conta}/estornar`).set(como('financeiro')).send({ motivo: 'Boleto devolvido' }).expect(403);
    await http.post(`/v1/contas-receber/${conta}/estornar`).set(como('gestor')).send({ motivo: 'Boleto devolvido' }).expect(201);
    expect(await prisma.comissao.count({ where: { contaReceberId: conta } })).toBe(0);
    expect((await prisma.contaReceber.findUniqueOrThrow({ where: { id: conta } })).status).toBe('aberta');
  });
});
