import { normalizarTelefone } from '../src/whatsapp/whatsapp.provider';
import { criarClienteCompleto, montarApp } from './helpers';

describe('WhatsApp (e2e)', () => {
  let ctx: Awaited<ReturnType<typeof montarApp>>;
  let orcamentoId: string;
  let chamadoId: string;

  beforeAll(async () => {
    ctx = await montarApp(['admin', 'atendente', 'tecnico']);
    const { http, como, prisma } = ctx;
    const { cliente } = await criarClienteCompleto(prisma);
    const servico = await prisma.servico.create({ data: { codigo: 'S', descricao: 'Limpeza', preco: 150, custo: 50 } });
    chamadoId = (await http.post('/v1/chamados').set(como('atendente')).send({ clienteId: cliente.id, descricao: 'Limpeza anual', prioridade: 'baixa', origem: 'whatsapp' })).body.id;
    const validade = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);
    orcamentoId = (await http.post('/v1/orcamentos').set(como('atendente')).send({ chamadoId, itens: [{ tipo: 'servico', servicoId: servico.id, qtd: 1 }], desconto: 0, validade })).body.id;
  });
  afterAll(() => ctx.app.close());

  it('normaliza telefone com DDI 55', () => {
    expect(normalizarTelefone('(62) 99999-0000')).toBe('5562999990000');
    expect(normalizarTelefone('+55 62 3333-4444')).toBe('556233334444');
  });

  let link: string;

  it('envia orçamento: link wa.me + link público do PDF, mensagem vinculada, orçamento vira "enviado"', async () => {
    const { http, como, prisma } = ctx;
    await http.post('/v1/whatsapp/enviar-documento').set(como('tecnico')).send({ tipo: 'orcamento', id: orcamentoId }).expect(403);
    const r = await http.post('/v1/whatsapp/enviar-documento').set(como('atendente')).send({ tipo: 'orcamento', id: orcamentoId }).expect(201);
    expect(r.body.modo).toBe('link');
    expect(r.body.link).toMatch(/^https:\/\/wa\.me\/5562999990000\?text=/);
    expect(r.body.semConsentimento).toBe(true);
    const texto = decodeURIComponent(r.body.link.split('text=')[1]);
    link = texto.match(/\/d\/([\w-]+)/)![1];
    expect(texto).toContain('orçamento ORC-');
    expect(r.body.mensagem).toMatchObject({ direcao: 'saida', documentoTipo: 'orcamento', chamadoId, provider: 'manual' });
    expect((await prisma.orcamento.findUniqueOrThrow({ where: { id: orcamentoId } })).status).toBe('enviado');
  });

  it('link público baixa o PDF sem login; token inválido → 410', async () => {
    const r = await ctx.http.get(`/v1/publico/documentos/${link}`).buffer(true).expect(200);
    expect(r.body.subarray(0, 4).toString()).toBe('%PDF');
    await ctx.http.get('/v1/publico/documentos/token-falso').expect(410);
  }, 60_000);

  it('inbox: conversa do cliente com histórico; registrar resposta recebida', async () => {
    const { http, como } = ctx;
    const lista = await http.get('/v1/whatsapp/conversas').set(como('atendente')).expect(200);
    expect(lista.body.total).toBe(1);
    const conv = lista.body.itens[0];
    expect(conv.cliente.nome).toBe('Cliente Teste');
    await http.post(`/v1/whatsapp/conversas/${conv.id}/recebida`).set(como('atendente')).send({ corpo: 'Pode fazer, aprovado!', chamadoId }).expect(201);
    const det = await http.get(`/v1/whatsapp/conversas/${conv.id}`).set(como('atendente')).expect(200);
    expect(det.body.mensagens.map((m: { direcao: string }) => m.direcao)).toEqual(['saida', 'entrada']);
  });
});
