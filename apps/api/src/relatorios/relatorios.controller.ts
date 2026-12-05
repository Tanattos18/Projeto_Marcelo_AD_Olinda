import { Controller, Get, Module, Query } from '@nestjs/common';
import { IsOptional, Matches } from 'class-validator';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { Roles, UsuarioAtual, UsuarioJwt } from '../common/auth.decorators';
import { INTERNOS } from '../common/dtos';

const GESTAO = ['admin', 'gestor', 'financeiro'] as const;
const FUSO = 'America/Sao_Paulo';

class PeriodoQuery {
  /** AAAA-MM-DD (padrão: primeiro dia do mês). */
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) de?: string;
  /** AAAA-MM-DD inclusive (padrão: hoje). */
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) ate?: string;
}

const hoje = () => new Date().toLocaleDateString('en-CA', { timeZone: FUSO });

/** Período [de, ate] em dias de Goiânia → instantes [inicio, fim). */
function periodo(q: PeriodoQuery) {
  const ate = q.ate ?? hoje();
  const de = q.de ?? `${ate.slice(0, 7)}-01`;
  return { de, ate, inicio: new Date(`${de}T00:00:00-03:00`), fim: new Date(new Date(`${ate}T00:00:00-03:00`).getTime() + 86_400_000) };
}

const num = (v: unknown) => Number(v ?? 0);

/** Relatórios (RF-REF-038) e painel inicial. Agregações em SQL; datas no fuso de Goiânia. */
@Controller('relatorios')
export class RelatoriosController {
  constructor(private readonly prisma: PrismaService) {}

  /** Painel inicial: indicadores operacionais para todos; financeiros só para gestão. */
  @Roles(...INTERNOS)
  @Get('painel')
  async painel(@UsuarioAtual() u: UsuarioJwt) {
    const inicioDia = new Date(`${hoje()}T00:00:00-03:00`);
    const fimDia = new Date(inicioDia.getTime() + 86_400_000);
    const tec = u.perfil === 'tecnico' ? { tecnico: { usuarioId: u.sub } } : {};
    const [chamados, osHoje, emExecucao, aguardando, estoqueBaixo] = await Promise.all([
      this.prisma.chamado.findMany({ where: { status: { notIn: ['concluido', 'cancelado'] } }, select: { criadoEm: true, slaVenceEm: true } }),
      this.prisma.os.count({ where: { ...tec, agendadoPara: { gte: inicioDia, lt: fimDia }, status: { not: 'cancelada' } } }),
      this.prisma.os.count({ where: { ...tec, status: 'em_execucao' } }),
      this.prisma.os.count({ where: { status: 'aberta' } }),
      this.prisma.$queryRaw<{ n: bigint }[]>`SELECT COUNT(*) n FROM peca WHERE ativo AND estoque_atual < estoque_min`,
    ]);
    const agora = Date.now();
    const sla = chamados.reduce(
      (s, c) => {
        const frac = (agora - c.criadoEm.getTime()) / (c.slaVenceEm.getTime() - c.criadoEm.getTime());
        if (frac >= 1) s.estourado++;
        else if (frac >= 0.8) s.alerta++;
        return s;
      },
      { alerta: 0, estourado: 0 },
    );
    const base = {
      chamadosAbertos: chamados.length,
      slaAlerta: sla.alerta,
      slaEstourado: sla.estourado,
      osHoje,
      osEmExecucao: emExecucao,
      osAguardandoAgenda: aguardando,
      pecasAbaixoMinimo: num(estoqueBaixo[0]?.n),
    };
    if (!(GESTAO as readonly string[]).includes(u.perfil)) return base;
    const mes = periodo({});
    const [vencido, aReceber, recebidoMes, orcPendentes] = await Promise.all([
      this.prisma.contaReceber.aggregate({ where: { status: 'aberta', vencimento: { lt: new Date(`${hoje()}T00:00:00Z`) } }, _sum: { valor: true }, _count: true }),
      this.prisma.contaReceber.aggregate({ where: { status: 'aberta' }, _sum: { valor: true } }),
      this.prisma.contaReceber.aggregate({ where: { status: 'paga', pagoEm: { gte: new Date(`${mes.de}T00:00:00Z`), lte: new Date(`${mes.ate}T00:00:00Z`) } }, _sum: { valor: true } }),
      this.prisma.orcamento.count({ where: { status: 'enviado' } }),
    ]);
    return {
      ...base,
      orcamentosAguardando: orcPendentes,
      aReceber: num(aReceber._sum.valor),
      vencido: num(vencido._sum.valor),
      parcelasVencidas: vencido._count,
      recebidoMes: num(recebidoMes._sum.valor),
    };
  }

  /** OS por status e por técnico no período (pela data de criação da OS). */
  @Roles(...GESTAO)
  @Get('os')
  async os(@Query() q: PeriodoQuery) {
    const p = periodo(q);
    const linhas = await this.prisma.$queryRaw<{ tecnico: string | null; status: string; n: bigint }[]>`
      SELECT u.nome AS tecnico, o.status::text AS status, COUNT(*) AS n
      FROM os o LEFT JOIN tecnico t ON t.id = o.tecnico_id LEFT JOIN usuario u ON u.id = t.usuario_id
      WHERE o.criado_em >= ${p.inicio} AND o.criado_em < ${p.fim}
      GROUP BY u.nome, o.status ORDER BY u.nome NULLS LAST`;
    const porStatus: Record<string, number> = {};
    const porTecnico = new Map<string, Record<string, number>>();
    for (const l of linhas) {
      porStatus[l.status] = (porStatus[l.status] ?? 0) + num(l.n);
      const t = porTecnico.get(l.tecnico ?? 'Sem técnico') ?? {};
      t[l.status] = num(l.n);
      porTecnico.set(l.tecnico ?? 'Sem técnico', t);
    }
    return { ...p, total: Object.values(porStatus).reduce((a, b) => a + b, 0), porStatus, porTecnico: [...porTecnico].map(([nome, s]) => ({ nome, ...s })) };
  }

  /** Faturamento: valor das OS finalizadas no período (emitido) × recebido × a receber. */
  @Roles(...GESTAO)
  @Get('faturamento')
  async faturamento(@Query() q: PeriodoQuery) {
    const p = periodo(q);
    const porDia = await this.prisma.$queryRaw<{ dia: string; os: bigint; valor: Prisma.Decimal }[]>`
      SELECT to_char(o.finalizada_em AT TIME ZONE 'UTC' AT TIME ZONE ${FUSO}, 'YYYY-MM-DD') AS dia, COUNT(*) AS os,
             SUM(COALESCE(s.total, 0) + COALESCE(pc.total, 0) - o.desconto) AS valor
      FROM os o
      LEFT JOIN (SELECT os_id, SUM(total) total FROM os_item_servico GROUP BY os_id) s ON s.os_id = o.id
      LEFT JOIN (SELECT os_id, SUM(total) total FROM os_item_peca GROUP BY os_id) pc ON pc.os_id = o.id
      WHERE o.status = 'finalizada' AND o.finalizada_em >= ${p.inicio} AND o.finalizada_em < ${p.fim}
      GROUP BY 1 ORDER BY 1`;
    const [recebido, aReceber] = await Promise.all([
      this.prisma.contaReceber.aggregate({ where: { status: 'paga', pagoEm: { gte: new Date(`${p.de}T00:00:00Z`), lte: new Date(`${p.ate}T00:00:00Z`) } }, _sum: { valor: true } }),
      this.prisma.contaReceber.aggregate({ where: { status: 'aberta' }, _sum: { valor: true } }),
    ]);
    const dias = porDia.map((d) => ({ dia: d.dia, os: num(d.os), valor: num(d.valor) }));
    return {
      ...p,
      dias,
      totalFinalizado: dias.reduce((s, d) => s + d.valor, 0),
      osFinalizadas: dias.reduce((s, d) => s + d.os, 0),
      recebido: num(recebido._sum.valor),
      aReceber: num(aReceber._sum.valor),
    };
  }

  /** SLA dos chamados abertos no período: no prazo × fora do prazo, por prioridade. */
  @Roles(...GESTAO)
  @Get('sla')
  async sla(@Query() q: PeriodoQuery) {
    const p = periodo(q);
    const linhas = await this.prisma.$queryRaw<{ prioridade: string; total: bigint; no_prazo: bigint; fora: bigint; abertos: bigint }[]>`
      SELECT prioridade::text,
        COUNT(*) AS total,
        COUNT(*) FILTER (WHERE status = 'concluido' AND encerrado_em <= sla_vence_em) AS no_prazo,
        COUNT(*) FILTER (WHERE (status = 'concluido' AND encerrado_em > sla_vence_em) OR (status NOT IN ('concluido','cancelado') AND now() > sla_vence_em)) AS fora,
        COUNT(*) FILTER (WHERE status NOT IN ('concluido','cancelado')) AS abertos
      FROM chamado WHERE criado_em >= ${p.inicio} AND criado_em < ${p.fim} AND status <> 'cancelado'
      GROUP BY prioridade`;
    const porPrioridade = linhas.map((l) => ({ prioridade: l.prioridade, total: num(l.total), noPrazo: num(l.no_prazo), fora: num(l.fora), abertos: num(l.abertos) }));
    const concluidosAvaliados = porPrioridade.reduce((s, l) => s + l.noPrazo + l.fora, 0);
    const noPrazo = porPrioridade.reduce((s, l) => s + l.noPrazo, 0);
    return { ...p, porPrioridade, cumprimento: concluidosAvaliados ? noPrazo / concluidosAvaliados : null };
  }

  /** Peças consumidas em OS no período (saídas − estornos), com custo. */
  @Roles(...GESTAO, 'estoque')
  @Get('pecas')
  async pecas(@Query() q: PeriodoQuery) {
    const p = periodo(q);
    const linhas = await this.prisma.$queryRaw<{ codigo: string; descricao: string; unidade: string; qtd: Prisma.Decimal; custo: Prisma.Decimal }[]>`
      SELECT pc.codigo, pc.descricao, pc.unidade, -SUM(m.qtd) AS qtd, -SUM(m.qtd) * pc.custo AS custo
      FROM mov_estoque m JOIN peca pc ON pc.id = m.peca_id
      WHERE m.tipo IN ('saida_os', 'estorno_os') AND m.data >= ${p.inicio} AND m.data < ${p.fim}
      GROUP BY pc.id HAVING SUM(m.qtd) <> 0 ORDER BY 4 DESC`;
    const itens = linhas.map((l) => ({ ...l, qtd: num(l.qtd), custo: num(l.custo) }));
    return { ...p, itens, custoTotal: itens.reduce((s, i) => s + i.custo, 0) };
  }
}

@Module({ controllers: [RelatoriosController] })
export class RelatoriosModule {}
