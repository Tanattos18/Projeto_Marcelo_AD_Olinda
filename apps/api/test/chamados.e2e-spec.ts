import { anoAtual } from '../src/common/sequencia';
import { criarClienteCompleto, montarApp } from './helpers';

describe('Chamados (e2e)', () => {
  let ctx: Awaited<ReturnType<typeof montarApp>>;
  let base: Awaited<ReturnType<typeof criarClienteCompleto>>;
  let chamadoId: string;

  beforeAll(async () => {
    ctx = await montarApp(['admin', 'atendente', 'tecnico']);
    base = await criarClienteCompleto(ctx.prisma);
  });
  afterAll(() => ctx.app.close());

  const novo = (extra = {}) => ({
    clienteId: base.cliente.id,
    localId: base.local.id,
    equipamentoId: base.equipamento.id,
    descricao: 'Ar não gela',
    prioridade: 'media',
    origem: 'telefone',
    ...extra,
  });

  it('abre chamado com número sequencial do ano, SLA da prioridade e histórico inicial', async () => {
    const { http, como } = ctx;
    const r1 = await http.post('/v1/chamados').set(como('atendente')).send(novo()).expect(201);
    const r2 = await http.post('/v1/chamados').set(como('atendente')).send(novo({ prioridade: 'urgente' })).expect(201);
    chamadoId = r1.body.id;
    expect(r1.body.numero).toBe(`CH-${anoAtual()}-0001`);
    expect(r2.body.numero).toBe(`CH-${anoAtual()}-0002`);
    expect(r1.body.slaHoras).toBe(48);
    expect(r2.body.slaHoras).toBe(4);
    const det = await http.get(`/v1/chamados/${chamadoId}`).set(como('tecnico')).expect(200);
    expect(det.body.historico).toHaveLength(1);
    expect(det.body.sla).toBe('ok');
  });

  it('números não se repetem sob concorrência', async () => {
    const { http, como } = ctx;
    const rs = await Promise.all(Array.from({ length: 8 }, () => http.post('/v1/chamados').set(como('atendente')).send(novo())));
    const numeros = rs.map((r) => r.body.numero);
    expect(new Set(numeros).size).toBe(8);
  });

  it('equipamento de outro cliente → 422; técnico não abre chamado', async () => {
    const { http, como, prisma } = ctx;
    const outro = await criarClienteCompleto(prisma, '11222333000181');
    await http.post('/v1/chamados').set(como('atendente')).send(novo({ equipamentoId: outro.equipamento.id })).expect(422);
    await http.post('/v1/chamados').set(como('tecnico')).send(novo()).expect(403);
  });

  it('triagem: mudar prioridade recalcula SLA e registra histórico; transição inválida → 409', async () => {
    const { http, como } = ctx;
    const r = await http
      .patch(`/v1/chamados/${chamadoId}/triagem`)
      .set(como('atendente'))
      .send({ status: 'em_triagem', prioridade: 'alta', observacao: 'Cliente ligou de novo' })
      .expect(200);
    expect(r.body.slaHoras).toBe(24);
    expect(new Date(r.body.slaVenceEm).getTime() - new Date(r.body.criadoEm).getTime()).toBe(24 * 3_600_000);
    await http.patch(`/v1/chamados/${chamadoId}/triagem`).set(como('atendente')).send({ status: 'concluido' }).expect(409);
    const det = await http.get(`/v1/chamados/${chamadoId}`).set(como('atendente')).expect(200);
    expect(det.body.historico[1]).toMatchObject({ statusDe: 'aberto', statusPara: 'em_triagem', prioridadeDe: 'media', prioridadePara: 'alta' });
  });

  it('anexo: aceita imagem, recusa tipo não permitido, baixa o arquivo', async () => {
    const { http, como } = ctx;
    const png = Buffer.from('89504e470d0a1a0a', 'hex');
    const r = await http
      .post(`/v1/chamados/${chamadoId}/anexos`)
      .set(como('atendente'))
      .attach('arquivos', png, { filename: 'foto.png', contentType: 'image/png' })
      .expect(201);
    await http
      .post(`/v1/chamados/${chamadoId}/anexos`)
      .set(como('atendente'))
      .attach('arquivos', Buffer.from('x'), { filename: 'virus.exe', contentType: 'application/octet-stream' })
      .expect(400);
    const arq = await http.get(`/v1/chamados/${chamadoId}/anexos/${r.body[0].id}`).set(como('tecnico')).expect(200);
    expect(Buffer.compare(arq.body, png)).toBe(0);
  });

  it('comentário interno e visível ao cliente', async () => {
    const { http, como } = ctx;
    await http.post(`/v1/chamados/${chamadoId}/comentarios`).set(como('tecnico')).send({ corpo: 'Nota interna' }).expect(201);
    await http
      .post(`/v1/chamados/${chamadoId}/comentarios`)
      .set(como('atendente'))
      .send({ corpo: 'Vamos agendar', visivelCliente: true })
      .expect(201);
    const det = await http.get(`/v1/chamados/${chamadoId}`).set(como('atendente')).expect(200);
    expect(det.body.comentarios.map((c: { visivelCliente: boolean }) => c.visivelCliente)).toEqual([false, true]);
  });

  it('cancelar exige motivo, encerra e bloqueia nova triagem', async () => {
    const { http, como } = ctx;
    await http.post(`/v1/chamados/${chamadoId}/cancelar`).set(como('atendente')).send({ motivo: '' }).expect(400);
    await http.post(`/v1/chamados/${chamadoId}/cancelar`).set(como('atendente')).send({ motivo: 'Cliente desistiu' }).expect(201);
    await http.patch(`/v1/chamados/${chamadoId}/triagem`).set(como('atendente')).send({ prioridade: 'baixa' }).expect(409);
    const lista = await http.get('/v1/chamados').set(como('atendente')).expect(200);
    expect(lista.body.itens.find((c: { id: string }) => c.id === chamadoId)).toBeUndefined();
  });
});
