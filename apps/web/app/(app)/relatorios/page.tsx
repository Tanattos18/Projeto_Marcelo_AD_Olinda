import Link from 'next/link';
import { api } from '@/lib/api';
import { PRIORIDADE, STATUS_OS, brl, num } from '@/lib/formato';
import { Button, Card, Input, Tabela, Td, Th } from '@/components/ui';

type Faturamento = { dias: { dia: string; os: number; valor: number }[]; totalFinalizado: number; osFinalizadas: number; recebido: number; aReceber: number };
type RelOs = { total: number; porStatus: Record<string, number>; porTecnico: ({ nome: string } & Record<string, number>)[] };
type Sla = { porPrioridade: { prioridade: string; total: number; noPrazo: number; fora: number; abertos: number }[]; cumprimento: number | null };
type Pecas = { itens: { codigo: string; descricao: string; unidade: string; qtd: number; custo: number }[]; custoTotal: number };

const ABAS = [
  ['faturamento', 'Faturamento'],
  ['os', 'Ordens de serviço'],
  ['sla', 'SLA'],
  ['pecas', 'Peças consumidas'],
] as const;

const Numero = ({ rotulo, valor, sub }: { rotulo: string; valor: string; sub?: string }) => (
  <Card className="p-4">
    <p className="text-sm text-muted">{rotulo}</p>
    <p className="text-2xl font-semibold tabular-nums">{valor}</p>
    {sub && <p className="text-xs text-muted">{sub}</p>}
  </Card>
);

/** Barras de uma série (valor por dia): uma cor, topo arredondado, dica ao passar o mouse; a tabela abaixo traz os números. */
function BarrasDia({ dias: comValor, de, ate }: { dias: Faturamento['dias']; de: string; ate: string }) {
  // Todos os dias do período (sem OS = zero), para a escala de tempo não enganar.
  const porDia = new Map(comValor.map((d) => [d.dia, d]));
  const dias: Faturamento['dias'] = [];
  for (let t = Date.parse(`${de}T12:00:00Z`); t <= Date.parse(`${ate}T12:00:00Z`) && dias.length < 93; t += 86_400_000) {
    const dia = new Date(t).toISOString().slice(0, 10);
    dias.push(porDia.get(dia) ?? { dia, os: 0, valor: 0 });
  }
  const max = Math.max(...dias.map((d) => d.valor), 1);
  return (
    <figure className="space-y-2">
      <figcaption className="text-sm font-medium">Valor das OS finalizadas por dia</figcaption>
      <div className="flex h-40 items-end justify-around gap-[2px] border-b border-border" role="img" aria-label="Gráfico de barras do valor finalizado por dia; números na tabela abaixo">
        {dias.map((d) => (
          <div
            key={d.dia}
            title={`${d.dia.split('-').reverse().join('/')}: ${brl(d.valor)} (${d.os} OS)`}
            className="max-w-6 min-w-[3px] flex-1 rounded-t bg-primary/85 hover:bg-primary"
            style={{ height: d.valor ? `${Math.max(2, (d.valor / max) * 100)}%` : '1px' }}
          />
        ))}
      </div>
      <div className="flex justify-between text-xs text-muted">
        <span>{dias[0]?.dia.split('-').reverse().join('/')}</span>
        <span>{dias.at(-1)?.dia.split('-').reverse().join('/')}</span>
      </div>
    </figure>
  );
}

/** Relatórios gerenciais (RF-REF-038). Comissões ficam em Financeiro → Comissões. */
export default async function RelatoriosPage({ searchParams }: { searchParams: Promise<{ aba?: string; de?: string; ate?: string }> }) {
  const sp = await searchParams;
  const hoje = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
  const { aba = 'faturamento', de = `${hoje.slice(0, 8)}01`, ate = hoje } = sp;
  const q = new URLSearchParams({ de, ate });
  const link = (a: string) => `/relatorios?${new URLSearchParams({ aba: a, de, ate })}`;

  let conteudo: React.ReactNode;
  if (aba === 'os') {
    const r = await api<RelOs>(`/relatorios/os?${q}`);
    const status = Object.keys(STATUS_OS);
    conteudo = (
      <>
        <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <Numero rotulo="OS criadas" valor={String(r.total)} />
          {status.map((s) => <Numero key={s} rotulo={STATUS_OS[s]} valor={String(r.porStatus[s] ?? 0)} />)}
        </div>
        <Tabela>
          <thead><tr><Th>Técnico</Th>{status.map((s) => <Th key={s} className="text-right">{STATUS_OS[s]}</Th>)}</tr></thead>
          <tbody>
            {r.porTecnico.length === 0 && <tr><Td className="text-muted">Sem OS no período.</Td></tr>}
            {r.porTecnico.map((t) => (
              <tr key={t.nome}><Td>{t.nome}</Td>{status.map((s) => <Td key={s} className="text-right tabular-nums">{t[s] ?? 0}</Td>)}</tr>
            ))}
          </tbody>
        </Tabela>
      </>
    );
  } else if (aba === 'sla') {
    const r = await api<Sla>(`/relatorios/sla?${q}`);
    conteudo = (
      <>
        <div className="grid gap-3 sm:grid-cols-3">
          <Numero rotulo="Cumprimento do SLA" valor={r.cumprimento == null ? '—' : `${Math.round(r.cumprimento * 100)}%`} sub="chamados concluídos dentro do prazo" />
        </div>
        <Tabela>
          <thead><tr><Th>Prioridade</Th><Th className="text-right">Chamados</Th><Th className="text-right">No prazo</Th><Th className="text-right">Fora do prazo</Th><Th className="text-right">Ainda abertos</Th></tr></thead>
          <tbody>
            {r.porPrioridade.length === 0 && <tr><Td className="text-muted">Sem chamados no período.</Td></tr>}
            {r.porPrioridade.map((p) => (
              <tr key={p.prioridade}>
                <Td>{PRIORIDADE[p.prioridade]}</Td>
                <Td className="text-right tabular-nums">{p.total}</Td>
                <Td className="text-right tabular-nums">{p.noPrazo}</Td>
                <Td className={`text-right tabular-nums ${p.fora ? 'font-medium text-danger' : ''}`}>{p.fora}</Td>
                <Td className="text-right tabular-nums">{p.abertos}</Td>
              </tr>
            ))}
          </tbody>
        </Tabela>
      </>
    );
  } else if (aba === 'pecas') {
    const r = await api<Pecas>(`/relatorios/pecas?${q}`);
    conteudo = (
      <>
        <div className="grid gap-3 sm:grid-cols-3"><Numero rotulo="Custo das peças aplicadas" valor={brl(r.custoTotal)} /></div>
        <Tabela>
          <thead><tr><Th>Peça</Th><Th className="text-right">Quantidade</Th><Th className="text-right">Custo</Th></tr></thead>
          <tbody>
            {r.itens.length === 0 && <tr><Td className="text-muted">Nenhuma peça consumida no período.</Td></tr>}
            {r.itens.map((i) => (
              <tr key={i.codigo}><Td>{i.codigo} — {i.descricao}</Td><Td className="text-right tabular-nums">{num(i.qtd)} {i.unidade}</Td><Td className="text-right tabular-nums">{brl(i.custo)}</Td></tr>
            ))}
          </tbody>
        </Tabela>
      </>
    );
  } else {
    const r = await api<Faturamento>(`/relatorios/faturamento?${q}`);
    conteudo = (
      <>
        <div className="grid gap-3 sm:grid-cols-3">
          <Numero rotulo="Finalizado no período" valor={brl(r.totalFinalizado)} sub={`${r.osFinalizadas} OS`} />
          <Numero rotulo="Recebido no período" valor={brl(r.recebido)} />
          <Numero rotulo="A receber (em aberto)" valor={brl(r.aReceber)} />
        </div>
        {r.dias.length > 0 && <Card><BarrasDia dias={r.dias} de={de} ate={ate} /></Card>}
        <Tabela>
          <thead><tr><Th>Dia</Th><Th className="text-right">OS finalizadas</Th><Th className="text-right">Valor</Th></tr></thead>
          <tbody>
            {r.dias.length === 0 && <tr><Td className="text-muted">Nenhuma OS finalizada no período.</Td></tr>}
            {r.dias.map((d) => (
              <tr key={d.dia}><Td>{d.dia.split('-').reverse().join('/')}</Td><Td className="text-right tabular-nums">{d.os}</Td><Td className="text-right tabular-nums">{brl(d.valor)}</Td></tr>
            ))}
          </tbody>
        </Tabela>
      </>
    );
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Relatórios</h1>
      <form className="flex flex-wrap items-end gap-3">
        <input type="hidden" name="aba" value={aba} />
        <label className="space-y-1 text-sm"><span className="block text-muted">De</span><Input type="date" name="de" defaultValue={de} className="w-40" /></label>
        <label className="space-y-1 text-sm"><span className="block text-muted">Até</span><Input type="date" name="ate" defaultValue={ate} className="w-40" /></label>
        <Button variant="outline">Aplicar</Button>
      </form>
      <nav className="flex flex-wrap gap-2 border-b border-border" aria-label="Relatórios">
        {ABAS.map(([v, l]) => (
          <Link key={v} href={link(v)} className={`-mb-px border-b-2 px-3 py-2 text-sm ${aba === v ? 'border-primary font-medium text-primary' : 'border-transparent text-muted'}`}>{l}</Link>
        ))}
        <Link href="/financeiro?aba=comissoes" className="-mb-px border-b-2 border-transparent px-3 py-2 text-sm text-muted">Comissões →</Link>
      </nav>
      {conteudo}
    </div>
  );
}
