import { anoAtual } from '../src/common/sequencia';
import { hashSenha } from '../src/auth/auth.service';
import { criarClienteCompleto, montarApp, SENHA } from './helpers';

describe('OS e agenda (e2e)', () => {
  let ctx: Awaited<ReturnType<typeof montarApp>>;
  let chamadoId: string;
  let servicoId: string;
  let tecnicoId: string;
  let outroTecnicoToken: string;
  const amanha = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  const as = (hora: string) => `${amanha}T${hora}:00-03:00`;

  beforeAll(async () => {
    ctx = await montarApp(['admin', 'gestor', 'atendente', 'tecnico']);
    const { http, como, prisma, ids } = ctx;
    const { cliente, equipamento } = await criarClienteCompleto(prisma);
    chamadoId = (
      await http.post('/v1/chamados').set(como('atendente')).send({ clienteId: cliente.id, equipamentoId: equipamento.id, descricao: 'Instalar', prioridade: 'media', origem: 'telefone' })
    ).body.id;
    servicoId = (await prisma.servico.create({ data: { codigo: 'S1', descricao: 'Instalação', preco: 400, custo: 100 } })).id;
    tecnicoId = (await prisma.tecnico.create({ data: { usuarioId: ids.tecnico, especialidades: [], custoHora: 50, comissaoPct: 10 } })).id;
    // Segundo técnico, para testar o escopo "técnico só vê as suas".
    const u2 = await prisma.usuario.create({ data: { nome: 'Tec 2', email: 'tec2@t.local', perfil: 'tecnico', senhaHash: await hashSenha(SENHA) } });
    await prisma.tecnico.create({ data: { usuarioId: u2.id, especialidades: [], custoHora: 50, comissaoPct: 10 } });
    outroTecnicoToken = (await http.post('/v1/auth/login').send({ email: 'tec2@t.local', senha: SENHA })).body.accessToken;
  });
  afterAll(() => ctx.app.close());

  let osId: string;

  it('aprovar orçamento gera OS com itens e desconto, e põe o chamado em atendimento (RN-REF-004)', async () => {
    const { http, como } = ctx;
    const o = (
      await http.post('/v1/orcamentos').set(como('atendente')).send({ chamadoId, itens: [{ tipo: 'servico', servicoId, qtd: 1 }], desconto: 50, validade: amanha })
    ).body;
    const ap = await http.post(`/v1/orcamentos/${o.id}/aprovar`).set(como('atendente')).expect(201);
    expect(ap.body.gerado.numero).toBe(`OS-${anoAtual()}-0001`);
    osId = ap.body.gerado.id;
    const os = await http.get(`/v1/os/${osId}`).set(como('atendente')).expect(200);
    expect(os.body).toMatchObject({ status: 'aberta', desconto: '50', orcamentoId: o.id });
    expect(os.body.itensServico).toHaveLength(1);
    const ch = await http.get(`/v1/chamados/${chamadoId}`).set(como('atendente')).expect(200);
    expect(ch.body.status).toBe('em_atendimento');
  });

  it('agenda; conflito de horário → 409 com a OS conflitante; horário encostado é permitido', async () => {
    const { http, como } = ctx;
    await http.patch(`/v1/os/${osId}/agendar`).set(como('atendente')).send({ tecnicoId, agendadoPara: as('09:00'), duracaoMin: 120 }).expect(200);
    const os2 = (await http.post('/v1/os').set(como('atendente')).send({ chamadoId, itens: [] }).expect(201)).body;
    const r = await http.patch(`/v1/os/${os2.id}/agendar`).set(como('atendente')).send({ tecnicoId, agendadoPara: as('10:00') }).expect(409);
    expect(r.body).toMatchObject({ code: 'AGENDA_CONFLITO', details: { osId } });
    await http.patch(`/v1/os/${os2.id}/agendar`).set(como('atendente')).send({ tecnicoId, agendadoPara: as('11:00') }).expect(200);
  });

  it('dois agendamentos simultâneos no mesmo horário: só um passa (EXCLUDE no banco)', async () => {
    const { http, como } = ctx;
    const a = (await http.post('/v1/os').set(como('atendente')).send({ chamadoId, itens: [] })).body;
    const b = (await http.post('/v1/os').set(como('atendente')).send({ chamadoId, itens: [] })).body;
    const rs = await Promise.all(
      [a, b].map((o) => http.patch(`/v1/os/${o.id}/agendar`).set(como('atendente')).send({ tecnicoId, agendadoPara: as('15:00') })),
    );
    expect(rs.map((r) => r.status).sort()).toEqual([200, 409]);
  });

  it('técnico vê só as próprias OS; outro técnico recebe 404', async () => {
    const { http, como } = ctx;
    const minhas = await http.get('/v1/os').set(como('tecnico')).expect(200);
    expect(minhas.body.total).toBe(3);
    const outro = { Authorization: `Bearer ${outroTecnicoToken}` };
    expect((await http.get('/v1/os').set(outro).expect(200)).body.total).toBe(0);
    await http.get(`/v1/os/${osId}`).set(outro).expect(404);
    await http.post(`/v1/os/${osId}/iniciar`).set(outro).expect(404);
  });

  it('agenda do dia lista o técnico com as OS em ordem', async () => {
    const r = await ctx.http.get(`/v1/agenda?data=${amanha}`).set(ctx.como('gestor')).expect(200);
    const t = r.body.tecnicos.find((x: { id: string }) => x.id === tecnicoId);
    expect(t.ordens.map((o: { agendadoPara: string }) => new Date(o.agendadoPara).getUTCHours())).toEqual([12, 14, 18]);
  });

  it('técnico inicia a OS; cancelar exige gestor e motivo (RN-REF-008)', async () => {
    const { http, como } = ctx;
    await http.post(`/v1/os/${osId}/iniciar`).set(como('tecnico')).expect(201);
    await http.patch(`/v1/os/${osId}/agendar`).set(como('atendente')).send({ tecnicoId, agendadoPara: as('16:00') }).expect(409);
    await http.post(`/v1/os/${osId}/cancelar`).set(como('atendente')).send({ motivo: 'Cliente cancelou' }).expect(403);
    await http.post(`/v1/os/${osId}/cancelar`).set(como('gestor')).send({ motivo: '' }).expect(400);
    const c = await http.post(`/v1/os/${osId}/cancelar`).set(como('gestor')).send({ motivo: 'Cliente cancelou' }).expect(201);
    expect(c.body.status).toBe('cancelada');
    await http.patch(`/v1/os/${osId}/itens`).set(como('atendente')).send({ itens: [], desconto: 0 }).expect(409);
  });
});
