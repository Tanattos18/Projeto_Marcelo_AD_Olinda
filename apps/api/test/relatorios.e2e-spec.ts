import { criarClienteCompleto, montarApp, osFinalizada } from './helpers';

describe('Relatórios (e2e)', () => {
  let ctx: Awaited<ReturnType<typeof montarApp>>;
  const hoje = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
  const periodo = `de=${hoje.slice(0, 8)}01&ate=${hoje}`;

  beforeAll(async () => {
    ctx = await montarApp(['admin', 'gestor', 'atendente', 'tecnico', 'financeiro']);
    const { prisma, http, como } = ctx;
    const { cliente } = await criarClienteCompleto(prisma);
    const servico = await prisma.servico.create({ data: { codigo: 'S', descricao: 'Manutenção', preco: 300, custo: 80 } });
    const peca = await prisma.peca.create({ data: { codigo: 'P', descricao: 'Filtro', unidade: 'un', preco: 50, custo: 20, estoqueAtual: 1, estoqueMin: 2 } });
    const osId = await osFinalizada(ctx, cliente.id, [
      { tipo: 'servico', servicoId: servico.id, qtd: 1 },
      { tipo: 'peca', pecaId: peca.id, qtd: 1 },
    ]);
    await http.post(`/v1/os/${osId}/faturar`).set(como('financeiro')).send({ parcelas: 2, primeiroVencimento: new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 10) }).expect(201);
  });
  afterAll(() => ctx.app.close());

  it('faturamento: OS finalizada no período e contas a receber', async () => {
    const r = await ctx.http.get(`/v1/relatorios/faturamento?${periodo}`).set(ctx.como('gestor')).expect(200);
    expect(r.body).toMatchObject({ totalFinalizado: 350, osFinalizadas: 1, recebido: 0, aReceber: 350 });
  });

  it('OS por status e técnico', async () => {
    const r = await ctx.http.get(`/v1/relatorios/os?${periodo}`).set(ctx.como('gestor')).expect(200);
    expect(r.body.porStatus).toEqual({ finalizada: 1 });
    expect(r.body.porTecnico).toEqual([{ nome: 'tecnico', finalizada: 1 }]);
  });

  it('SLA: chamado concluído dentro do prazo', async () => {
    const r = await ctx.http.get(`/v1/relatorios/sla?${periodo}`).set(ctx.como('gestor')).expect(200);
    expect(r.body.cumprimento).toBe(1);
    expect(r.body.porPrioridade).toEqual([expect.objectContaining({ prioridade: 'media', total: 1, noPrazo: 1, fora: 0 })]);
  });

  it('peças consumidas com custo', async () => {
    const r = await ctx.http.get(`/v1/relatorios/pecas?${periodo}`).set(ctx.como('gestor')).expect(200);
    expect(r.body.itens).toEqual([expect.objectContaining({ codigo: 'P', qtd: 1, custo: 20 })]);
  });

  it('painel: técnico não vê números financeiros; gestão vê vencidos', async () => {
    const { http, como } = ctx;
    await http.get(`/v1/relatorios/faturamento?${periodo}`).set(como('tecnico')).expect(403);
    const tec = await http.get('/v1/relatorios/painel').set(como('tecnico')).expect(200);
    expect(tec.body).not.toHaveProperty('aReceber');
    expect(tec.body.pecasAbaixoMinimo).toBe(1);
    const g = await http.get('/v1/relatorios/painel').set(como('gestor')).expect(200);
    expect(g.body).toMatchObject({ aReceber: 350, vencido: 175, parcelasVencidas: 1 });
  });
});
