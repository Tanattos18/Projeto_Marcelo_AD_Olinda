import { hashSenha } from '../src/auth/auth.service';
import { criarClienteCompleto, montarApp, PNG_1PX, SENHA } from './helpers';

/** CA-REF-002: o app registra a OS sem internet e sincroniza ao reconectar. */
describe('Sincronização do app do técnico (e2e)', () => {
  let ctx: Awaited<ReturnType<typeof montarApp>>;
  let osId: string;
  let tecnicoId: string;
  const amanha = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  const hoje = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
  let n = 0;
  const mut = (tipo: string, dados?: object, id = `m-${++n}-${Date.now()}`) => ({ id, tipo, osId, dados, criadoEm: new Date().toISOString() });

  beforeAll(async () => {
    ctx = await montarApp(['admin', 'gestor', 'atendente', 'tecnico']);
    const { http, como, prisma, ids } = ctx;
    const { cliente, equipamento } = await criarClienteCompleto(prisma);
    const chamado = (await http.post('/v1/chamados').set(como('atendente')).send({ clienteId: cliente.id, equipamentoId: equipamento.id, descricao: 'Revisão', prioridade: 'media', origem: 'telefone' })).body;
    osId = (await http.post('/v1/os').set(como('atendente')).send({ chamadoId: chamado.id, itens: [] })).body.id;
    tecnicoId = (await prisma.tecnico.create({ data: { usuarioId: ids.tecnico, especialidades: [], custoHora: 50, comissaoPct: 10 } })).id;
    await http.patch(`/v1/os/${osId}/agendar`).set(como('atendente')).send({ tecnicoId, agendadoPara: `${amanha}T09:00:00-03:00` }).expect(200);
  });
  afterAll(() => ctx.app.close());

  it('download traz as OS do técnico com cliente, local, equipamento e checklist', async () => {
    const { http, como } = ctx;
    await http.get('/v1/app/os').set(como('atendente')).expect(403);
    const r = await http.get(`/v1/app/os?data=${hoje}`).set(como('tecnico')).expect(200);
    expect(r.body.ordens).toHaveLength(1);
    expect(r.body.ordens[0]).toMatchObject({ id: osId, status: 'agendada', chamado: { cliente: { nome: 'Cliente Teste' } }, checklist: [] });
  });

  it('fila em ordem: iniciar → checklist → laudo → (fotos/assinatura) → finalizar; reenvio não duplica', async () => {
    const { http, como, prisma } = ctx;
    // Fotos e assinatura sobem antes das mutações (o app faz nessa ordem).
    await http.post(`/v1/os/${osId}/fotos`).set(como('tecnico')).field('tipo', 'depois').field('criadoOffline', 'true').field('idCliente', 'foto-app-1').attach('fotos', PNG_1PX, { filename: 'f.jpg', contentType: 'image/png' }).expect(201);
    await http.post(`/v1/os/${osId}/assinatura`).set(como('tecnico')).field('nome', 'Cliente').attach('assinatura', PNG_1PX, { filename: 'a.png', contentType: 'image/png' }).expect(201);
    const fila = [
      mut('iniciar'),
      mut('checklist', { respostas: [{ pergunta: 'Limpeza feita', resposta: 'ok' }] }),
      mut('laudo', { diagnostico: 'Filtro sujo', solucao: 'Limpeza' }),
      mut('finalizar'),
    ];
    const r = await http.post('/v1/app/mutacoes').set(como('tecnico')).send({ mutacoes: fila }).expect(201);
    expect(r.body.resultados.map((x: { ok: boolean }) => x.ok)).toEqual([true, true, true, true]);
    const os = await prisma.os.findUniqueOrThrow({ where: { id: osId } });
    expect(os).toMatchObject({ status: 'finalizada', diagnostico: 'Filtro sujo' });

    // Rede caiu depois de enviar: o app reenvia o mesmo lote.
    const de_novo = await http.post('/v1/app/mutacoes').set(como('tecnico')).send({ mutacoes: fila }).expect(201);
    expect(de_novo.body.resultados.every((x: { ok: boolean; repetida: boolean }) => x.ok && x.repetida)).toBe(true);
    expect(await prisma.osFoto.count({ where: { osId } })).toBe(1);
  });

  it('OS finalizada no servidor: alteração do app volta como conflito (RN-REF-010/015)', async () => {
    const r = await ctx.http.post('/v1/app/mutacoes').set(ctx.como('tecnico')).send({ mutacoes: [mut('laudo', { solucao: 'outra' })] }).expect(201);
    expect(r.body.resultados[0]).toMatchObject({ ok: false, conflito: true });
  });

  it('OS reatribuída a outro técnico: mutação recusada como conflito', async () => {
    const { http, como, prisma } = ctx;
    const u2 = await prisma.usuario.create({ data: { nome: 'Tec 2', email: 'tec2@t.local', perfil: 'tecnico', senhaHash: await hashSenha(SENHA) } });
    const t2 = await prisma.tecnico.create({ data: { usuarioId: u2.id, especialidades: [], custoHora: 50, comissaoPct: 10 } });
    const cliente = await prisma.cliente.findFirstOrThrow();
    const chamado = (await http.post('/v1/chamados').set(como('atendente')).send({ clienteId: cliente.id, descricao: 'Outro serviço', prioridade: 'media', origem: 'telefone' })).body;
    osId = (await http.post('/v1/os').set(como('atendente')).send({ chamadoId: chamado.id, itens: [] })).body.id;
    await http.patch(`/v1/os/${osId}/agendar`).set(como('atendente')).send({ tecnicoId, agendadoPara: `${amanha}T14:00:00-03:00` }).expect(200);
    await http.patch(`/v1/os/${osId}/agendar`).set(como('atendente')).send({ tecnicoId: t2.id, agendadoPara: `${amanha}T14:00:00-03:00` }).expect(200);
    const r = await http.post('/v1/app/mutacoes').set(como('tecnico')).send({ mutacoes: [mut('iniciar')] }).expect(201);
    expect(r.body.resultados[0]).toMatchObject({ ok: false, conflito: true });
  });
});
