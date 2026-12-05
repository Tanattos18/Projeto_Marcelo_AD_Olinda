import { criarClienteCompleto, montarApp, osFinalizada } from './helpers';

describe('NFS-e (e2e)', () => {
  let ctx: Awaited<ReturnType<typeof montarApp>>;
  let osId: string;
  let servicoId: string;
  let clienteId: string;

  beforeAll(async () => {
    ctx = await montarApp(['admin', 'gestor', 'atendente', 'tecnico', 'financeiro']);
    const { prisma } = ctx;
    clienteId = (await criarClienteCompleto(prisma)).cliente.id;
    servicoId = (await prisma.servico.create({ data: { codigo: 'S', descricao: 'Manutenção', preco: 300, custo: 80 } })).id;
    const pecaId = (await prisma.peca.create({ data: { codigo: 'P', descricao: 'Filtro', unidade: 'un', preco: 50, custo: 20, estoqueAtual: 5 } })).id;
    osId = await osFinalizada(ctx, clienteId, [
      { tipo: 'servico', servicoId, qtd: 1 },
      { tipo: 'peca', pecaId, qtd: 1 },
    ]);
  });
  afterAll(() => ctx.app.close());

  it('exige configuração fiscal e código fiscal do serviço (RN-REF-007)', async () => {
    const { http, como } = ctx;
    const r1 = await http.post(`/v1/os/${osId}/nfse`).set(como('financeiro')).expect(422);
    expect(r1.body.code).toBe('NFSE_NAO_CONFIGURADA');
    await ctx.prisma.empresaConfig.update({
      where: { id: 1 },
      data: { inscricaoMunicipal: '123456', nfseJson: { optanteSimples: true, aliquotaIss: 2, incluirPecas: true } },
    });
    const r2 = await http.post(`/v1/os/${osId}/nfse`).set(como('financeiro')).expect(422);
    expect(r2.body.message).toContain('código fiscal');
    await http.patch(`/v1/servicos/${servicoId}`).set(como('admin')).send({ codigoFiscal: '1401' }).expect(400);
    await http.patch(`/v1/servicos/${servicoId}`).set(como('admin')).send({ codigoFiscal: '14.01' }).expect(200);
  });

  it('emite pela OS com XML e PDF guardados (CA-REF-005); não emite duas vezes', async () => {
    const { http, como } = ctx;
    await http.post(`/v1/os/${osId}/nfse`).set(como('tecnico')).expect(403);
    const r = await http.post(`/v1/os/${osId}/nfse`).set(como('financeiro')).expect(201);
    expect(r.body).toMatchObject({ status: 'autorizada', valor: '350', codigoFiscal: '14.01', provider: 'simulado' });
    expect(r.body.numero).toBeTruthy();
    expect(r.body.discriminacao).toContain('Peça aplicada: Filtro');
    const xml = await http.get(`/v1/nfse/${r.body.id}/xml`).set(como('atendente')).buffer(true).expect(200);
    expect(xml.text).toContain('<ItemListaServico>14.01</ItemListaServico>');
    const pdf = await http.get(`/v1/nfse/${r.body.id}/pdf`).set(como('atendente')).buffer(true).expect(200);
    expect(pdf.body.subarray(0, 4).toString()).toBe('%PDF');
    await http.post(`/v1/os/${osId}/nfse`).set(como('financeiro')).expect(409);
  }, 60_000);

  it('cancelar exige gestor e motivo (RN-REF-008); depois a OS pode emitir de novo', async () => {
    const { http, como } = ctx;
    const nota = (await http.get(`/v1/nfse?osId=${osId}`).set(como('financeiro'))).body.itens[0];
    await http.post(`/v1/nfse/${nota.id}/cancelar`).set(como('financeiro')).send({ motivo: 'Valor emitido errado na nota' }).expect(403);
    await http.post(`/v1/nfse/${nota.id}/cancelar`).set(como('gestor')).send({ motivo: 'curto' }).expect(400);
    const c = await http.post(`/v1/nfse/${nota.id}/cancelar`).set(como('gestor')).send({ motivo: 'Valor emitido errado na nota' }).expect(201);
    expect(c.body.status).toBe('cancelada');
    await http.post(`/v1/os/${osId}/nfse`).set(como('financeiro')).expect(201);
  }, 60_000);

  it('nota avulsa', async () => {
    const r = await ctx.http
      .post('/v1/nfse')
      .set(ctx.como('financeiro'))
      .send({ clienteId, discriminacao: 'Visita técnica avulsa', valor: 120, codigoFiscal: '14.01' })
      .expect(201);
    expect(r.body).toMatchObject({ status: 'autorizada', osId: null, valor: '120' });
  }, 60_000);
});
