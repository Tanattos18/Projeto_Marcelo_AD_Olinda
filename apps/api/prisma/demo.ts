/**
 * Dados de demonstração: ~2 meses de operação de uma empresa de refrigeração em Goiânia.
 *   npx ts-node --transpile-only prisma/demo.ts            → cria (só se não houver clientes)
 *   npx ts-node --transpile-only prisma/demo.ts --limpar   → apaga todo o operacional + usuários @demo.local
 * Dados fictícios (nomes, CPF/CNPJ gerados, telefones). Grava direto no banco para poder usar datas no passado,
 * seguindo as mesmas regras da API (SLA, numeração, estoque, parcelas, comissão por parcela baixada).
 */
import { Prisma, PrismaClient, Prioridade } from '@prisma/client';
import * as argon2 from 'argon2';
import { randomBytes } from 'node:crypto';

const prisma = new PrismaClient();
const D = Prisma.Decimal;

// PRNG determinístico: a mesma demo toda vez.
let semente = 20261206;
const rnd = () => ((semente = (semente * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
const um = <T>(xs: readonly T[]) => xs[int(0, xs.length - 1)];

const HORA = 3_600_000;
const DIA = 24 * HORA;
const AGORA = new Date();
/** Dia (meia-noite em Goiânia) N dias atrás/à frente + hora local. */
const em = (dias: number, hora = 9, min = 0) => {
  const hoje = AGORA.toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
  return new Date(new Date(`${hoje}T00:00:00-03:00`).getTime() + dias * DIA + hora * HORA + min * 60_000);
};
const soData = (d: Date) => new Date(`${d.toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })}T00:00:00Z`);

function cpf() {
  const n = Array.from({ length: 9 }, () => int(0, 9));
  for (const p of [10, 11]) {
    const s = n.reduce((acc, d, i) => acc + d * (p - i), 0) % 11;
    n.push(s < 2 ? 0 : 11 - s);
  }
  return n.join('');
}
function cnpj() {
  const n = [...Array.from({ length: 8 }, () => int(0, 9)), 0, 0, 0, 1];
  for (const pesos of [[5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2], [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]]) {
    const s = pesos.reduce((acc, p, i) => acc + n[i] * p, 0) % 11;
    n.push(s < 2 ? 0 : 11 - s);
  }
  return n.join('');
}

const BAIRROS = ['Setor Bueno', 'Setor Marista', 'Jardim Goiás', 'Setor Oeste', 'Setor Sul', 'Jardim América', 'Setor Pedro Ludovico', 'Parque Amazônia', 'Setor Nova Suíça', 'Alto da Glória'];
const RUAS = ['Rua T-37', 'Avenida T-63', 'Rua 1137', 'Avenida 85', 'Rua 9', 'Avenida Portugal', 'Rua C-149', 'Avenida Jamel Cecílio', 'Rua 90', 'Avenida República do Líbano'];
const endereco = () => ({ logradouro: um(RUAS), numero: String(int(10, 2500)), bairro: um(BAIRROS), cidade: 'Goiânia', uf: 'GO', cep: `74${int(100, 899)}${int(100, 999)}`, ibge: '5208707' });
const fone = () => `(62) 9${int(8100, 9999)}-${int(1000, 9999)}`;

const PF = ['Ana Paula Ribeiro', 'Marcos Vinícius Alves', 'Fernanda Castro', 'Ricardo Mendes', 'Juliana Prado', 'Paulo Henrique Rocha', 'Camila Freitas', 'Eduardo Lacerda', 'Patrícia Nogueira', 'Gustavo Teixeira'];
const PJ = ['Clínica Odontológica Sorriso Vivo', 'Restaurante Sabor do Cerrado', 'Condomínio Residencial Parque das Flores', 'Escritório Moura & Associados', 'Academia Corpo em Forma', 'Padaria Pão Dourado', 'Laboratório Vida Análises', 'Hotel Executivo Goiânia', 'Supermercado Bom Preço', 'Edifício Comercial Trade Center'];

const SERVICOS = [
  { codigo: 'MP-SPLIT', descricao: 'Manutenção preventiva split (limpeza completa)', preco: 220, custo: 70 },
  { codigo: 'INST-9-12', descricao: 'Instalação split 9.000 a 12.000 BTU', preco: 550, custo: 180 },
  { codigo: 'INST-18-24', descricao: 'Instalação split 18.000 a 24.000 BTU', preco: 750, custo: 250 },
  { codigo: 'CARGA-GAS', descricao: 'Carga de gás refrigerante', preco: 280, custo: 90 },
  { codigo: 'VISITA', descricao: 'Visita técnica e diagnóstico', preco: 120, custo: 40 },
  { codigo: 'TROCA-COMP', descricao: 'Troca de compressor (mão de obra)', preco: 650, custo: 220 },
  { codigo: 'MP-CASSETE', descricao: 'Manutenção preventiva cassete', preco: 380, custo: 120 },
  { codigo: 'DESINST', descricao: 'Desinstalação de equipamento', preco: 180, custo: 60 },
];
const PECAS = [
  { codigo: 'CAP-35', descricao: 'Capacitor 35 µF', unidade: 'un', preco: 45, custo: 18, min: 10 },
  { codigo: 'CAP-45', descricao: 'Capacitor 45 µF', unidade: 'un', preco: 55, custo: 22, min: 8 },
  { codigo: 'GAS-R410', descricao: 'Gás R-410A', unidade: 'kg', preco: 95, custo: 48, min: 8 },
  { codigo: 'GAS-R32', descricao: 'Gás R-32', unidade: 'kg', preco: 85, custo: 42, min: 6 },
  { codigo: 'TUBO-1/4', descricao: 'Tubo de cobre 1/4"', unidade: 'm', preco: 38, custo: 19, min: 20 },
  { codigo: 'TUBO-3/8', descricao: 'Tubo de cobre 3/8"', unidade: 'm', preco: 48, custo: 24, min: 20 },
  { codigo: 'SUPORTE', descricao: 'Suporte para condensadora', unidade: 'par', preco: 75, custo: 32, min: 6 },
  { codigo: 'CONTROLE', descricao: 'Controle remoto universal', unidade: 'un', preco: 60, custo: 25, min: 4 },
  { codigo: 'SENSOR-T', descricao: 'Sensor de temperatura', unidade: 'un', preco: 70, custo: 28, min: 5 },
  { codigo: 'DRENO', descricao: 'Mangueira de dreno', unidade: 'm', preco: 12, custo: 4, min: 30 },
];
const PROBLEMAS = [
  ['Ar não está gelando', 'Baixa carga de gás refrigerante, vazamento na conexão da evaporadora.', 'Reparo da conexão, vácuo e carga de gás.', ['CARGA-GAS'], ['GAS-R410']],
  ['Pingando água dentro do ambiente', 'Dreno obstruído e bandeja suja.', 'Desobstrução do dreno e limpeza completa.', ['MP-SPLIT'], ['DRENO']],
  ['Condensadora não liga', 'Capacitor do compressor estufado.', 'Troca do capacitor e teste de partida.', ['VISITA'], ['CAP-35']],
  ['Manutenção preventiva semestral', 'Equipamento com filtros saturados.', 'Limpeza de filtros, serpentinas e verificação elétrica.', ['MP-SPLIT'], []],
  ['Instalação de novo aparelho', 'Instalação nova.', 'Instalação com tubulação, suporte e teste de estanqueidade.', ['INST-9-12'], ['TUBO-1/4', 'TUBO-3/8', 'SUPORTE']],
  ['Barulho alto na condensadora', 'Hélice desbalanceada e suporte solto.', 'Fixação do suporte e balanceamento.', ['VISITA'], ['SUPORTE']],
  ['Controle remoto não funciona', 'Controle danificado.', 'Substituição do controle e configuração.', ['VISITA'], ['CONTROLE']],
  ['Cassete com cheiro ruim', 'Acúmulo de fungos na serpentina.', 'Higienização completa com bactericida.', ['MP-CASSETE'], []],
  ['Instalação de 18.000 BTU na sala', 'Instalação nova.', 'Instalação completa e orientação ao cliente.', ['INST-18-24'], ['TUBO-1/4', 'TUBO-3/8', 'SUPORTE', 'GAS-R32']],
  ['Desliga sozinho depois de minutos', 'Sensor de temperatura com defeito.', 'Troca do sensor e teste de ciclo.', ['VISITA'], ['SENSOR-T']],
] as const;
const CHECKLIST = ['Limpeza dos filtros', 'Limpeza da serpentina', 'Verificação do dreno', 'Medição de pressão', 'Teste de temperatura de saída', 'Aperto de conexões elétricas'];
const SLA: Record<Prioridade, number> = { baixa: 72, media: 48, alta: 24, urgente: 4 };

/**
 * Apaga todo o operacional (para começar a usar de verdade). Mantém admin/usuários internos, empresa_config e auditoria.
 * DELETE em ordem de dependência — TRUNCATE CASCADE apagaria a tabela usuario inteira (FK do login do portal → cliente).
 */
async function limpar() {
  const ordem = [
    'wa_mensagem', 'wa_conversa', 'documento_publico', 'app_mutacao', 'comissao', 'conta_receber', 'nfse', 'mov_estoque',
    'os_foto', 'os_reabertura', 'os_item_servico', 'os_item_peca', 'os', 'orcamento_item', 'orcamento', 'chamado_anexo',
    'chamado_historico', 'comentario', 'chamado', 'portal_convite', 'tecnico',
  ];
  await prisma.$transaction(async (tx) => {
    for (const t of ordem) await tx.$executeRawUnsafe(`DELETE FROM "${t}"`);
    await tx.usuario.deleteMany({ where: { OR: [{ clienteId: { not: null } }, { email: { endsWith: '@demo.local' } }] } });
    for (const t of ['equipamento', 'local', 'cliente', 'peca', 'servico', 'checklist_modelo', 'sequencia']) {
      await tx.$executeRawUnsafe(`DELETE FROM "${t}"`);
    }
  }, { timeout: 120_000 });
  console.log('Dados de demonstração removidos (admin, configurações e auditoria mantidos).');
}

async function main() {
  if (process.argv.includes('--limpar')) return limpar();
  if (await prisma.cliente.count()) throw new Error('Já existem clientes: a demonstração só roda em banco sem dados operacionais.');
  const admin = await prisma.usuario.findFirstOrThrow({ where: { perfil: 'admin' } });
  const senhaInutil = await argon2.hash(randomBytes(32).toString('hex'), { type: argon2.argon2id });

  // Equipe
  const equipe = [
    ['Juliana Martins', 'atendente'],
    ['Roberto Almeida', 'financeiro'],
    ['Carlos Souza', 'tecnico', 10, 65],
    ['Rafael Lima', 'tecnico', 8, 55],
    ['Diego Martins', 'tecnico', 9, 60],
  ] as const;
  const tecnicos: { id: string; usuarioId: string; pct: number; nome: string }[] = [];
  for (const [nome, perfil, pct, custo] of equipe) {
    const u = await prisma.usuario.create({
      data: { nome, perfil, senhaHash: senhaInutil, email: `${nome.split(' ')[0].toLowerCase()}@demo.local`, criadoEm: em(-75) },
    });
    if (perfil === 'tecnico') {
      const t = await prisma.tecnico.create({
        data: { usuarioId: u.id, especialidades: ['Split', 'Cassete', ...(nome.startsWith('Carlos') ? ['VRF'] : [])], custoHora: custo!, comissaoPct: pct!, criadoEm: em(-75) },
      });
      tecnicos.push({ id: t.id, usuarioId: u.id, pct: pct!, nome });
    }
  }
  const atendente = (await prisma.usuario.findFirstOrThrow({ where: { email: 'juliana@demo.local' } })).id;

  // Catálogo
  const modelo = await prisma.checklistModelo.create({ data: { nome: 'Manutenção / reparo de split', itens: CHECKLIST, criadoPor: admin.id } });
  const servicos = new Map<string, { id: string; descricao: string; preco: number }>();
  for (const s of SERVICOS) {
    const r = await prisma.servico.create({
      data: { ...s, codigoFiscal: '14.01', checklistModeloId: s.codigo.startsWith('MP') || s.codigo === 'VISITA' ? modelo.id : null, criadoEm: em(-75) },
    });
    servicos.set(s.codigo, { id: r.id, descricao: s.descricao, preco: s.preco });
  }
  const pecas = new Map<string, { id: string; descricao: string; preco: number; saldo: Prisma.Decimal }>();
  for (const p of PECAS) {
    const r = await prisma.peca.create({
      data: { codigo: p.codigo, descricao: p.descricao, unidade: p.unidade, preco: p.preco, custo: p.custo, estoqueMin: p.min, criadoEm: em(-75) },
    });
    pecas.set(p.codigo, { id: r.id, descricao: p.descricao, preco: p.preco, saldo: new D(0) });
  }
  // Compras iniciais e reposição no meio do período.
  const mov = async (codigo: string, tipo: 'entrada' | 'saida_os', qtd: number, data: Date, osId?: string, motivo?: string): Promise<void> => {
    const p = pecas.get(codigo)!;
    // Sem estoque negativo na demo (RN-REF-002): compra de reposição no dia anterior.
    if (tipo === 'saida_os' && p.saldo.add(qtd).lt(0)) {
      const min = PECAS.find((x) => x.codigo === codigo)!.min;
      await mov(codigo, 'entrada', min * 2, new Date(data.getTime() - DIA), undefined, `NF ${int(10000, 99999)} - reposição`);
    }
    p.saldo = p.saldo.add(qtd);
    await prisma.movEstoque.create({ data: { pecaId: p.id, tipo, qtd, saldoApos: p.saldo, osId, motivo, usuarioId: admin.id, data } });
  };
  for (const p of PECAS) await mov(p.codigo, 'entrada', p.min * 3, em(-62, 10), undefined, `NF ${int(10000, 99999)} - compra inicial`);

  // Clientes, locais, equipamentos
  const clientes: { id: string; nome: string; telefone: string; equipamentos: { id: string; localId: string }[] }[] = [];
  const nomes = [...PF.map((n) => [n, 'PF'] as const), ...PJ.map((n) => [n, 'PJ'] as const)];
  for (const [i, [nome, tipo]] of nomes.entries()) {
    const telefone = fone();
    const c = await prisma.cliente.create({
      data: {
        tipo,
        nome,
        cpfCnpj: tipo === 'PF' ? cpf() : cnpj(),
        email: `${nome.split(' ')[0].toLowerCase().normalize('NFD').replace(/[^a-z]/g, '')}${i}@exemplo.com.br`,
        telefone,
        enderecoJson: endereco(),
        consentimentoComunicacao: rnd() > 0.2,
        consentimentoEm: em(-70),
        criadoEm: em(-int(60, 75)),
        criadoPor: atendente,
      },
    });
    const equipamentos: { id: string; localId: string }[] = [];
    const nLocais = tipo === 'PJ' && rnd() > 0.5 ? 2 : 1;
    for (let l = 0; l < nLocais; l++) {
      const local = await prisma.local.create({
        data: {
          clienteId: c.id,
          apelido: tipo === 'PF' ? (l ? 'Casa de campo' : 'Residência') : l ? 'Filial' : 'Matriz',
          enderecoJson: endereco(),
          contato: tipo === 'PJ' ? `Recepção ${fone()}` : null,
          acesso: tipo === 'PJ' ? 'Portaria: avisar na recepção' : null,
        },
      });
      for (let e = 0; e < int(1, tipo === 'PJ' ? 4 : 2); e++) {
        const eq = await prisma.equipamento.create({
          data: {
            localId: local.id,
            tipo: tipo === 'PJ' && rnd() > 0.6 ? 'Cassete' : 'Split hi-wall',
            marca: um(['LG', 'Samsung', 'Midea', 'Daikin', 'Gree', 'Elgin']),
            modelo: um(['Dual Inverter', 'WindFree', 'Xtreme Save', 'EcoSwing', 'G-Top']),
            capacidade: um(['9000 BTU', '12000 BTU', '18000 BTU', '24000 BTU']),
            serie: `SN${int(100000, 999999)}`,
            garantiaFim: rnd() > 0.5 ? soData(em(int(30, 500))) : null,
          },
        });
        equipamentos.push({ id: eq.id, localId: local.id });
      }
    }
    clientes.push({ id: c.id, nome, telefone, equipamentos });
  }

  // Chamados ao longo de 60 dias (~2 por dia útil). Agenda sem sobreposição por técnico.
  const ocupado = new Set<string>();
  const vaga = (dia: number) => {
    for (const hora of [8, 10, 14, 16]) {
      for (const t of [...tecnicos].sort(() => rnd() - 0.5)) {
        const k = `${t.id}|${dia}|${hora}`;
        if (!ocupado.has(k)) return ocupado.add(k), { t, hora };
      }
    }
    return null;
  };
  let nCh = 0, nOrc = 0, nOs = 0;
  const numero = (p: string, n: number) => `${p}-${em(0).getFullYear()}-${String(n).padStart(4, '0')}`;

  for (let dia = -60; dia <= 0; dia++) {
    const semana = em(dia).getUTCDay();
    if (semana === 0 && dia < -4) continue; // domingo
    // Últimos dias com mais movimento (chamados em aberto e agenda da semana preenchida).
    const porDia = dia >= -4 ? int(3, 4) : semana === 6 ? 1 : int(1, 3);
    for (let k = 0; k < porDia; k++) {
      const cliente = um(clientes);
      const eq = um(cliente.equipamentos);
      const [descricao, diagnostico, solucao, codServ, codPecas] = um(PROBLEMAS);
      // Em aberto só ontem/hoje e com prazo folgado: a demo mostra SLA saudável, com 1–2 alertas.
      const recente = dia >= -1;
      const prioridade = recente ? um(['baixa', 'baixa', 'media'] as const) : um(['baixa', 'media', 'media', 'media', 'alta', 'alta', 'urgente'] as const);
      const aberto = em(dia, int(7, 17), int(0, 59));
      if (aberto > AGORA) continue;
      const ch = await prisma.chamado.create({
        data: {
          numero: numero('CH', ++nCh),
          clienteId: cliente.id,
          localId: eq.localId,
          equipamentoId: eq.id,
          descricao,
          prioridade,
          slaHoras: SLA[prioridade],
          slaVenceEm: new Date(aberto.getTime() + SLA[prioridade] * HORA),
          origem: um(['telefone', 'whatsapp', 'whatsapp', 'portal', 'email'] as const),
          criadoEm: aberto,
          criadoPor: atendente,
          historico: { create: { statusPara: 'aberto', prioridadePara: prioridade, observacao: 'Chamado aberto', usuarioId: atendente, criadoEm: aberto } },
        },
      });

      // Itens do serviço
      const itens = [
        ...codServ.map((c) => ({ tipo: 'servico' as const, ref: servicos.get(c)!, qtd: 1 })),
        ...codPecas.map((c) => ({ tipo: 'peca' as const, ref: pecas.get(c)!, qtd: c.startsWith('TUBO') ? int(3, 6) : c.startsWith('GAS') ? int(1, 2) : c === 'DRENO' ? int(2, 4) : 1, cod: c })),
      ];
      const subtotal = itens.reduce((s, i) => s.add(new D(i.ref.preco).mul(i.qtd)), new D(0));
      const desconto = rnd() > 0.75 ? subtotal.mul(0.05).toDecimalPlaces(2) : new D(0);

      // Parte dos recentes ainda sem orçamento (aguardando triagem).
      if (recente && rnd() < 0.25) continue;
      const reprovado = !recente && rnd() < 0.08;
      const orcEnviado = new Date(aberto.getTime() + int(2, 20) * HORA);

      const orc = await prisma.orcamento.create({
        data: {
          numero: numero('ORC', ++nOrc),
          chamadoId: ch.id,
          status: recente && rnd() > 0.4 ? 'enviado' : reprovado ? 'reprovado' : 'aprovado',
          subtotal,
          desconto,
          total: subtotal.sub(desconto),
          validade: soData(new Date(orcEnviado.getTime() + 15 * DIA)),
          enviadoEm: orcEnviado,
          criadoEm: new Date(aberto.getTime() + HORA),
          criadoPor: atendente,
          itens: {
            create: itens.map((i, ordem) => ({
              ordem,
              tipo: i.tipo,
              servicoId: i.tipo === 'servico' ? i.ref.id : null,
              pecaId: i.tipo === 'peca' ? (i.ref as { id: string }).id : null,
              descricao: i.ref.descricao,
              qtd: i.qtd,
              precoUnit: i.ref.preco,
              total: new D(i.ref.preco).mul(i.qtd),
            })),
          },
        },
      });

      if (orc.status === 'enviado') {
        await prisma.chamadoHistorico.create({ data: { chamadoId: ch.id, statusDe: 'aberto', statusPara: 'em_triagem', observacao: 'Orçamento enviado ao cliente', usuarioId: atendente, criadoEm: orcEnviado } });
        await prisma.chamado.update({ where: { id: ch.id }, data: { status: 'em_triagem' } });
        continue;
      }
      if (orc.status === 'reprovado') {
        const quando = new Date(orcEnviado.getTime() + int(10, 48) * HORA);
        const motivo = um(['Cliente achou o valor alto', 'Cliente vai trocar o aparelho', 'Cliente desistiu do serviço']);
        await prisma.orcamento.update({ where: { id: orc.id }, data: { reprovadoEm: quando, reprovadoMotivo: motivo } });
        await prisma.chamado.update({ where: { id: ch.id }, data: { status: 'cancelado', encerradoEm: quando, encerradoMotivo: `Orçamento ${orc.numero} reprovado: ${motivo}` } });
        await prisma.chamadoHistorico.create({ data: { chamadoId: ch.id, statusDe: 'aberto', statusPara: 'cancelado', observacao: motivo, usuarioId: atendente, criadoEm: quando } });
        continue;
      }

      // Aprovado → OS agendada 0–2 dias depois, conforme prioridade.
      const aprovadoEm = new Date(orcEnviado.getTime() + int(1, 8) * HORA);
      const portal = rnd() > 0.6;
      await prisma.orcamento.update({
        where: { id: orc.id },
        data: { aprovadoEm, aprovadoPor: portal ? admin.id : atendente, aprovadoVia: portal ? 'portal' : 'interno', aprovadoIp: portal ? `177.${int(10, 250)}.${int(0, 255)}.${int(1, 254)}` : null },
      });
      // Recentes: atendimento nos próximos dias (agenda da semana).
      let diaAg = recente ? int(1, 4) : dia + (prioridade === 'urgente' ? 0 : int(prioridade === 'alta' ? 0 : 1, 2));
      let v = vaga(diaAg);
      while (!v) v = vaga(++diaAg);
      const inicio = em(diaAg, v.hora);
      const fim = new Date(inicio.getTime() + 2 * HORA);
      const finalizada = fim < AGORA && diaAg < 0;
      const emExecucao = !finalizada && diaAg === 0 && inicio < AGORA;
      const os = await prisma.os.create({
        data: {
          numero: numero('OS', ++nOs),
          chamadoId: ch.id,
          orcamentoId: orc.id,
          tecnicoId: v.t.id,
          agendadoPara: inicio,
          agendadoAte: fim,
          status: finalizada ? 'finalizada' : emExecucao ? 'em_execucao' : 'agendada',
          desconto,
          criadoEm: aprovadoEm,
          criadoPor: atendente,
          ...(finalizada || emExecucao ? { iniciadaEm: inicio } : {}),
          ...(finalizada && {
            diagnostico,
            solucao,
            assinaturaNome: cliente.nome.split(' ').slice(0, 2).join(' '),
            finalizadaEm: new Date(fim.getTime() - int(0, 40) * 60_000),
            checklistJson: CHECKLIST.map((pergunta) => ({ pergunta, resposta: rnd() > 0.1 ? 'ok' : 'na' })),
          }),
          itensServico: {
            create: itens.filter((i) => i.tipo === 'servico').map((i) => ({ servicoId: i.ref.id, descricao: i.ref.descricao, qtd: i.qtd, precoUnit: i.ref.preco, total: new D(i.ref.preco).mul(i.qtd) })),
          },
          itensPeca: {
            create: itens.filter((i) => i.tipo === 'peca').map((i) => ({ pecaId: (i.ref as { id: string }).id, descricao: i.ref.descricao, qtd: i.qtd, precoUnit: i.ref.preco, total: new D(i.ref.preco).mul(i.qtd) })),
          },
        },
      });
      await prisma.chamadoHistorico.create({ data: { chamadoId: ch.id, statusDe: 'aberto', statusPara: 'em_atendimento', observacao: `OS ${os.numero} gerada`, usuarioId: atendente, criadoEm: aprovadoEm } });
      await prisma.chamado.update({ where: { id: ch.id }, data: { status: 'em_atendimento' } });
      if (!finalizada) continue;

      // Finalização: baixa de estoque, chamado concluído, contas a receber e comissões.
      for (const i of itens) if (i.tipo === 'peca') await mov((i as { cod: string }).cod, 'saida_os', -i.qtd, os.finalizadaEm!, os.id, `OS ${os.numero}`);
      await prisma.chamado.update({ where: { id: ch.id }, data: { status: 'concluido', encerradoEm: os.finalizadaEm } });
      await prisma.chamadoHistorico.create({ data: { chamadoId: ch.id, statusDe: 'em_atendimento', statusPara: 'concluido', observacao: `OS ${os.numero} finalizada`, usuarioId: v.t.usuarioId, criadoEm: os.finalizadaEm! } });

      const total = subtotal.sub(desconto);
      const n = total.gt(600) && rnd() > 0.4 ? int(2, 3) : 1;
      const centavos = total.mul(100).toNumber();
      const base = Math.floor(centavos / n);
      for (let p = 0; p < n; p++) {
        const valor = new D(p === 0 ? base + (centavos - base * n) : base).div(100);
        const venc = soData(new Date(os.finalizadaEm!.getTime() + (p * 30 + (n === 1 ? int(0, 5) : 5)) * DIA));
        // Pagas quando venceram (algumas atrasadas ficam em aberto para aparecer no painel).
        const paga = venc < soData(AGORA) && rnd() > 0.12;
        const pagoEm = paga ? soData(new Date(Math.min(venc.getTime() + int(-3, 4) * DIA, soData(AGORA).getTime()))) : null;
        const conta = await prisma.contaReceber.create({
          data: { osId: os.id, parcelaNum: p + 1, parcelas: n, valor, vencimento: venc, status: paga ? 'paga' : 'aberta', pagoEm, valorPago: paga ? valor : null, formaPagamento: paga ? um(['pix', 'pix', 'boleto', 'cartao_credito', 'dinheiro']) : null, criadoEm: os.finalizadaEm! },
        });
        if (paga) {
          const competencia = new Date(Date.UTC(pagoEm!.getUTCFullYear(), pagoEm!.getUTCMonth(), 1));
          const mesAtual = new Date(Date.UTC(AGORA.getFullYear(), AGORA.getMonth(), 1));
          await prisma.comissao.create({
            data: {
              osId: os.id,
              contaReceberId: conta.id,
              usuarioId: v.t.usuarioId,
              base: valor,
              pct: v.t.pct,
              valor: valor.mul(v.t.pct).div(100).toDecimalPlaces(2),
              competencia,
              // Meses fechados já pagos ao técnico.
              ...(competencia < mesAtual && { status: 'paga', pagaEm: new Date(competencia.getTime() + 35 * DIA) }),
            },
          });
        }
      }
    }
    // Reposição de estoque a cada ~3 semanas (deixa algumas peças abaixo do mínimo no fim).
    if (dia === -40 || dia === -20) {
      for (const p of PECAS) if (pecas.get(p.codigo)!.saldo.lt(p.min * 1.5) && rnd() > 0.25) await mov(p.codigo, 'entrada', p.min * 2, em(dia, 11), undefined, `NF ${int(10000, 99999)} - reposição`);
    }
  }

  for (const p of pecas.values()) await prisma.peca.update({ where: { id: p.id }, data: { estoqueAtual: p.saldo } });
  for (const [tipo, ultimo] of [['CH', nCh], ['ORC', nOrc], ['OS', nOs]] as const) {
    await prisma.sequencia.upsert({ where: { tipo_ano: { tipo, ano: em(0).getFullYear() } }, create: { tipo, ano: em(0).getFullYear(), ultimo }, update: { ultimo } });
  }

  // Algumas conversas de WhatsApp no inbox.
  for (const c of clientes.slice(0, 5)) {
    const conv = await prisma.waConversa.create({ data: { clienteId: c.id, telefone: `55${c.telefone.replace(/\D/g, '')}`, ultimaEm: em(-int(0, 10), 15) } });
    await prisma.waMensagem.createMany({
      data: [
        { conversaId: conv.id, direcao: 'entrada', corpo: 'Boa tarde! Meu ar está fazendo barulho, conseguem vir olhar?', provider: 'manual', usuarioId: atendente, enviadoEm: em(-int(5, 10), 14) },
        { conversaId: conv.id, direcao: 'saida', corpo: `Olá, ${c.nome.split(' ')[0]}! Conseguimos sim. Já abrimos o chamado e enviamos o orçamento.`, provider: 'manual', usuarioId: atendente, enviadoEm: em(-int(0, 4), 15) },
      ],
    });
  }

  console.log(`Demonstração criada: ${clientes.length} clientes, ${nCh} chamados, ${nOrc} orçamentos, ${nOs} OS.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
