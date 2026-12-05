import { criarClienteCompleto, montarApp } from './helpers';

const PNG = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082',
  'hex',
);

describe('Execução da OS (e2e)', () => {
  let ctx: Awaited<ReturnType<typeof montarApp>>;
  let osId: string;
  let chamadoId: string;
  const amanha = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);

  beforeAll(async () => {
    ctx = await montarApp(['admin', 'gestor', 'atendente', 'tecnico']);
    const { http, como, prisma, ids } = ctx;
    const { cliente, equipamento } = await criarClienteCompleto(prisma);
    const modelo = await http
      .post('/v1/checklist-modelos')
      .set(como('gestor'))
      .send({ nome: 'Manutenção split', itens: ['Limpar filtro', 'Medir pressão', ' '] })
      .expect(201);
    expect(modelo.body.itens).toEqual(['Limpar filtro', 'Medir pressão']);
    const servico = await prisma.servico.create({ data: { codigo: 'MP', descricao: 'Manutenção', preco: 200, custo: 50, checklistModeloId: modelo.body.id } });
    chamadoId = (
      await http.post('/v1/chamados').set(como('atendente')).send({ clienteId: cliente.id, equipamentoId: equipamento.id, descricao: 'Preventiva', prioridade: 'baixa', origem: 'telefone' })
    ).body.id;
    osId = (await http.post('/v1/os').set(como('atendente')).send({ chamadoId, itens: [{ tipo: 'servico', servicoId: servico.id, qtd: 1 }] }).expect(201)).body.id;
    const tecnico = await prisma.tecnico.create({ data: { usuarioId: ids.tecnico, especialidades: [], custoHora: 50, comissaoPct: 10 } });
    await http.patch(`/v1/os/${osId}/agendar`).set(como('atendente')).send({ tecnicoId: tecnico.id, agendadoPara: `${amanha}T08:00:00-03:00` }).expect(200);
  });
  afterAll(() => ctx.app.close());

  it('checklist vem do modelo do serviço e guarda respostas', async () => {
    const { http, como } = ctx;
    const ex = await http.get(`/v1/os/${osId}/execucao`).set(como('tecnico')).expect(200);
    expect(ex.body.checklist.map((c: { pergunta: string }) => c.pergunta)).toEqual(['Limpar filtro', 'Medir pressão']);
    const r = await http
      .put(`/v1/os/${osId}/checklist`)
      .set(como('tecnico'))
      .send({ respostas: [{ pergunta: 'Limpar filtro', resposta: 'ok' }, { pergunta: 'Medir pressão', resposta: 'nao_ok', obs: 'Baixa' }] })
      .expect(200);
    expect(r.body[1]).toMatchObject({ resposta: 'nao_ok', obs: 'Baixa' });
  });

  it('não finaliza sem iniciar; nem sem diagnóstico, solução e assinatura (RN-REF-001)', async () => {
    const { http, como } = ctx;
    await http.post(`/v1/os/${osId}/finalizar`).set(como('tecnico')).expect(409);
    await http.post(`/v1/os/${osId}/iniciar`).set(como('tecnico')).expect(201);
    const r = await http.post(`/v1/os/${osId}/finalizar`).set(como('tecnico')).expect(422);
    expect(r.body.details.faltando).toHaveLength(3);
  });

  it('fotos (com idCliente idempotente), laudo, assinatura → finaliza e conclui o chamado', async () => {
    const { http, como } = ctx;
    const enviar = () =>
      http.post(`/v1/os/${osId}/fotos`).set(como('tecnico')).field('tipo', 'antes').field('criadoOffline', 'true').field('idCliente', 'app-foto-1').attach('fotos', PNG, { filename: 'a.png', contentType: 'image/png' });
    const f1 = await enviar().expect(201);
    const f2 = await enviar().expect(201);
    expect(f2.body[0].id).toBe(f1.body[0].id);
    expect(f1.body[0].criadoOffline).toBe(true);
    await http.post(`/v1/os/${osId}/fotos`).set(como('tecnico')).field('tipo', 'depois').attach('fotos', PNG, { filename: 'b.png', contentType: 'image/png' }).expect(201);

    await http.patch(`/v1/os/${osId}/laudo`).set(como('tecnico')).send({ diagnostico: 'Filtro sujo', solucao: 'Limpeza completa' }).expect(200);
    await http.post(`/v1/os/${osId}/assinatura`).set(como('tecnico')).field('nome', 'João Cliente').attach('assinatura', PNG, { filename: 'ass.png', contentType: 'image/png' }).expect(201);

    const fin = await http.post(`/v1/os/${osId}/finalizar`).set(como('tecnico')).expect(201);
    expect(fin.body.status).toBe('finalizada');
    const ch = await http.get(`/v1/chamados/${chamadoId}`).set(como('atendente')).expect(200);
    expect(ch.body.status).toBe('concluido');
  });

  it('OS finalizada não muda sem reabertura; reabrir exige gestor e motivo (RN-REF-010)', async () => {
    const { http, como, prisma } = ctx;
    await http.patch(`/v1/os/${osId}/laudo`).set(como('tecnico')).send({ solucao: 'outra' }).expect(409);
    await http.post(`/v1/os/${osId}/reabrir`).set(como('tecnico')).send({ motivo: 'Cliente reclamou' }).expect(403);
    await http.post(`/v1/os/${osId}/reabrir`).set(como('gestor')).send({ motivo: 'Cliente reclamou' }).expect(201);
    expect(await prisma.osReabertura.count({ where: { osId } })).toBe(1);
    expect((await http.get(`/v1/chamados/${chamadoId}`).set(como('atendente'))).body.status).toBe('em_atendimento');
    await http.patch(`/v1/os/${osId}/laudo`).set(como('tecnico')).send({ solucao: 'Limpeza + recarga' }).expect(200);
    await http.post(`/v1/os/${osId}/finalizar`).set(como('tecnico')).expect(201);
  });

  it('PDF da OS com fotos, checklist e assinatura (CA-REF-004)', async () => {
    const r = await ctx.http.get(`/v1/os/${osId}/pdf`).set(ctx.como('atendente')).buffer(true).expect(200);
    expect(r.body.subarray(0, 4).toString()).toBe('%PDF');
    expect(r.body.length).toBeGreaterThan(5000);
  }, 60_000);
});
