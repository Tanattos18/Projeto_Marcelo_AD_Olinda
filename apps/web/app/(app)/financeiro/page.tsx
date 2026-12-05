import Link from 'next/link';
import type { Pagina, UsuarioPublico } from '@refrigeracao/shared';
import { api } from '@/lib/api';
import { FORMAS, brl, dataBR, pode } from '@/lib/formato';
import { baixarAction, estornarAction, pagarComissoesAction } from './actions';
import { Form } from '@/components/form';
import { Badge, Button, Card, Input, Select, Tabela, Td, Th } from '@/components/ui';

type Conta = {
  id: string;
  parcelaNum: number;
  parcelas: number;
  valor: string;
  vencimento: string;
  status: string;
  pagoEm: string | null;
  formaPagamento: string | null;
  os: { id: string; numero: string; chamado: { cliente: { nome: string } } };
};
type Relatorio = {
  mes: string;
  comissoes: { id: string; base: string; pct: string; valor: string; status: string; usuario: { nome: string }; os: { id: string; numero: string }; contaReceber: { parcelaNum: number; parcelas: number; pagoEm: string } }[];
  porTecnico: { usuarioId: string; nome: string; base: string; valor: string; pendente: string }[];
  totalComissoes: string;
  parcelasBaixadas: { quantidade: number; valor: string };
};

const hoje = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });

export default async function FinanceiroPage({
  searchParams,
}: {
  searchParams: Promise<{ aba?: string; status?: string; q?: string; mes?: string }>;
}) {
  const { aba = 'contas', status = 'aberta', q = '', mes = hoje().slice(0, 7) } = await searchParams;
  const eu = await api<UsuarioPublico>('/auth/me');
  const gestor = pode(eu.perfil, 'cancelarOs');
  const abas = (
    <nav className="flex gap-2 border-b border-border" aria-label="Seções do financeiro">
      {[
        ['contas', 'Contas a receber'],
        ['comissoes', 'Comissões'],
      ].map(([v, l]) => (
        <Link key={v} href={`/financeiro?aba=${v}`} className={`-mb-px border-b-2 px-3 py-2 text-sm ${aba === v ? 'border-primary font-medium text-primary' : 'border-transparent text-muted'}`}>
          {l}
        </Link>
      ))}
    </nav>
  );

  if (aba === 'comissoes') {
    const r = await api<Relatorio>(`/comissoes?mes=${mes}`);
    const bate = Number(r.parcelasBaixadas.valor) > 0;
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-semibold">Financeiro</h1>
        {abas}
        <form className="flex gap-3">
          <input type="hidden" name="aba" value="comissoes" />
          <Input type="month" name="mes" defaultValue={mes} className="w-44" aria-label="Mês" />
          <Button variant="outline">Ver mês</Button>
        </form>
        <div className="grid gap-4 sm:grid-cols-3">
          <Card><p className="text-sm text-muted">Parcelas baixadas no mês</p><p className="text-2xl font-semibold">{brl(r.parcelasBaixadas.valor)}</p><p className="text-xs text-muted">{r.parcelasBaixadas.quantidade} parcela(s)</p></Card>
          <Card><p className="text-sm text-muted">Comissões do mês</p><p className="text-2xl font-semibold">{brl(r.totalComissoes)}</p></Card>
          <Card><p className="text-sm text-muted">Pendente de pagamento</p><p className="text-2xl font-semibold">{brl(r.porTecnico.reduce((s, t) => s + Number(t.pendente), 0))}</p></Card>
        </div>
        {bate && <p className="text-xs text-muted">As comissões nascem da baixa de cada parcela: a base soma exatamente o valor das parcelas baixadas de OS com técnico.</p>}

        <Tabela>
          <thead><tr><Th>Técnico</Th><Th className="text-right">Base</Th><Th className="text-right">Comissão</Th><Th className="text-right">A pagar</Th></tr></thead>
          <tbody>
            {r.porTecnico.length === 0 && <tr><Td className="text-muted">Sem comissões no mês.</Td></tr>}
            {r.porTecnico.map((t) => (
              <tr key={t.usuarioId}><Td>{t.nome}</Td><Td className="text-right">{brl(t.base)}</Td><Td className="text-right">{brl(t.valor)}</Td><Td className="text-right">{brl(t.pendente)}</Td></tr>
            ))}
          </tbody>
        </Tabela>

        {r.comissoes.length > 0 && (
          <Card>
            <h2 className="mb-3 font-medium">Detalhe</h2>
            <Form action={pagarComissoesAction} enviar="Marcar selecionadas como pagas">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-sm [&_td]:px-2 [&_th]:px-2">
                  <thead className="text-left text-xs text-muted uppercase">
                    <tr><th className="py-2" /><th>Técnico</th><th>OS / parcela</th><th>Baixa</th><th className="text-right">Base</th><th className="text-right">%</th><th className="text-right">Valor</th><th>Status</th></tr>
                  </thead>
                  <tbody>
                    {r.comissoes.map((c) => (
                      <tr key={c.id} className="border-t border-border">
                        <td className="py-2">{c.status === 'pendente' && eu.perfil !== 'tecnico' && <input type="checkbox" name="ids" value={c.id} aria-label="Selecionar comissão" className="h-4 w-4 accent-primary" />}</td>
                        <td>{c.usuario.nome}</td>
                        <td><Link href={`/os/${c.os.id}`} className="font-mono text-primary hover:underline">{c.os.numero}</Link> · {c.contaReceber.parcelaNum}/{c.contaReceber.parcelas}</td>
                        <td>{dataBR(c.contaReceber.pagoEm)}</td>
                        <td className="text-right">{brl(c.base)}</td>
                        <td className="text-right">{Number(c.pct).toLocaleString('pt-BR')}%</td>
                        <td className="text-right">{brl(c.valor)}</td>
                        <td><Badge tom={c.status === 'paga' ? 'neutro' : 'alerta'}>{c.status}</Badge></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Form>
          </Card>
        )}
      </div>
    );
  }

  const params = new URLSearchParams({ q, porPagina: '100' });
  if (status === 'vencidas') params.set('vencidas', 'true');
  else if (status) params.set('status', status);
  const contas = await api<Pagina<Conta> & { somaValor: string }>(`/contas-receber?${params}`);
  const hj = hoje();

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Financeiro</h1>
      {abas}
      <form className="flex flex-wrap gap-3">
        <input type="hidden" name="aba" value="contas" />
        <Input name="q" defaultValue={q} placeholder="OS ou cliente" className="max-w-xs" aria-label="Buscar" />
        <Select name="status" defaultValue={status} className="w-44" aria-label="Situação">
          <option value="aberta">Em aberto</option>
          <option value="vencidas">Vencidas</option>
          <option value="paga">Pagas</option>
          <option value="cancelada">Canceladas</option>
          <option value="">Todas</option>
        </Select>
        <Button variant="outline">Filtrar</Button>
      </form>
      <p className="text-sm text-muted">{contas.total} parcela(s) · total {brl(contas.somaValor)}</p>

      <Tabela>
        <thead><tr><Th>Vencimento</Th><Th>Cliente / OS</Th><Th className="text-right">Valor</Th><Th>Situação</Th><Th /></tr></thead>
        <tbody>
          {contas.itens.length === 0 && <tr><Td className="text-muted">Nenhuma parcela.</Td></tr>}
          {contas.itens.map((c) => {
            const vencida = c.status === 'aberta' && c.vencimento.slice(0, 10) < hj;
            return (
              <tr key={c.id}>
                <Td className={vencida ? 'font-medium text-danger' : ''}>{dataBR(c.vencimento)}</Td>
                <Td>
                  {c.os.chamado.cliente.nome}
                  <span className="block text-xs"><Link href={`/os/${c.os.id}`} className="font-mono text-primary hover:underline">{c.os.numero}</Link> · parcela {c.parcelaNum}/{c.parcelas}</span>
                </Td>
                <Td className="text-right">{brl(c.valor)}</Td>
                <Td>
                  <Badge tom={c.status === 'paga' ? 'neutro' : vencida ? 'inativo' : 'alerta'}>{vencida ? 'vencida' : c.status}</Badge>
                  {c.pagoEm && <span className="block text-xs text-muted">{dataBR(c.pagoEm)} · {FORMAS[c.formaPagamento ?? '']}</span>}
                </Td>
                <Td>
                  {c.status === 'aberta' && (
                    <Form action={baixarAction} enviar="Baixar" className="flex flex-wrap items-center gap-2">
                      <input type="hidden" name="id" value={c.id} />
                      <input type="hidden" name="osId" value={c.os.id} />
                      <Input type="date" name="pagoEm" defaultValue={hj} required className="w-36" aria-label="Data do pagamento" />
                      <Select name="formaPagamento" defaultValue="pix" className="w-36" aria-label="Forma de pagamento">
                        {Object.entries(FORMAS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                      </Select>
                    </Form>
                  )}
                  {c.status === 'paga' && gestor && (
                    <details>
                      <summary className="cursor-pointer text-xs text-muted">Estornar</summary>
                      <Form action={estornarAction} enviar="Estornar baixa" className="mt-2 flex flex-wrap gap-2">
                        <input type="hidden" name="id" value={c.id} />
                        <Input name="motivo" required minLength={5} placeholder="Motivo" aria-label="Motivo do estorno" className="w-48" />
                      </Form>
                    </details>
                  )}
                </Td>
              </tr>
            );
          })}
        </tbody>
      </Tabela>
    </div>
  );
}
