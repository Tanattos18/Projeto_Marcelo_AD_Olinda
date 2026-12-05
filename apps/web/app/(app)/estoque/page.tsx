import Link from 'next/link';
import type { Pagina, UsuarioPublico } from '@refrigeracao/shared';
import { api } from '@/lib/api';
import { dataHoraBR, num, pode } from '@/lib/formato';
import { ajusteAction, entradaAction } from './actions';
import { Form } from '@/components/form';
import { Badge, Campo, Card, Label, Select, Tabela, Td, Th } from '@/components/ui';

type Peca = { id: string; codigo: string; descricao: string; unidade: string; estoqueAtual: string };
type Mov = {
  id: string;
  tipo: string;
  qtd: string;
  saldoApos: string;
  motivo: string | null;
  data: string;
  usuarioNome: string;
  peca: { codigo: string; descricao: string; unidade: string };
  os: { id: string; numero: string } | null;
};
type Alerta = { id: string; codigo: string; descricao: string; unidade: string; estoque_atual: string; estoque_min: string };

const TIPO: Record<string, string> = { entrada: 'Entrada', saida_os: 'Saída (OS)', estorno_os: 'Estorno (OS)', ajuste: 'Ajuste' };

function SelectPeca({ pecas }: { pecas: Peca[] }) {
  return (
    <div className="space-y-1.5">
      <Label>Peça</Label>
      <Select name="pecaId" required defaultValue="" aria-label="Peça">
        <option value="" disabled>Escolha…</option>
        {pecas.map((p) => (
          <option key={p.id} value={p.id}>
            {p.codigo} — {p.descricao} (saldo {num(p.estoqueAtual)} {p.unidade})
          </option>
        ))}
      </Select>
    </div>
  );
}

export default async function EstoquePage({ searchParams }: { searchParams: Promise<{ pecaId?: string }> }) {
  const { pecaId = '' } = await searchParams;
  const [eu, pecas, alertas, movs] = await Promise.all([
    api<UsuarioPublico>('/auth/me'),
    api<Pagina<Peca>>('/pecas?porPagina=100'),
    api<Alerta[]>('/estoque/alertas'),
    api<Pagina<Mov>>(`/estoque/movimentacoes?porPagina=50${pecaId ? `&pecaId=${pecaId}` : ''}`),
  ]);
  const editor = pode(eu.perfil, 'pecas');

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Estoque</h1>

      {alertas.length > 0 && (
        <Card className="border-amber-300 bg-amber-50">
          <h2 className="mb-2 font-medium text-amber-900">Abaixo do mínimo ({alertas.length})</h2>
          <ul className="space-y-1 text-sm">
            {alertas.map((a) => (
              <li key={a.id}>
                <Link href={`/estoque?pecaId=${a.id}`} className="font-medium hover:underline">
                  {a.codigo} — {a.descricao}
                </Link>
                : {num(a.estoque_atual)} {a.unidade} (mínimo {num(a.estoque_min)})
              </li>
            ))}
          </ul>
        </Card>
      )}

      {editor && (
        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <h2 className="mb-3 font-medium">Entrada (compra / devolução)</h2>
            <Form action={entradaAction} enviar="Registrar entrada" limpar>
              <SelectPeca pecas={pecas.itens} />
              <div className="grid grid-cols-2 gap-4">
                <Campo nome="qtd" label="Quantidade" required inputMode="decimal" />
                <Campo nome="motivo" label="Documento / motivo" placeholder="NF 1234" />
              </div>
            </Form>
          </Card>
          <Card>
            <h2 className="mb-3 font-medium">Ajuste de inventário</h2>
            <Form action={ajusteAction} enviar="Registrar ajuste" limpar>
              <SelectPeca pecas={pecas.itens} />
              <div className="grid grid-cols-2 gap-4">
                <Campo nome="saldoContado" label="Saldo contado" required inputMode="decimal" />
                <Campo nome="motivo" label="Motivo" required minLength={3} placeholder="Inventário mensal" />
              </div>
            </Form>
          </Card>
        </div>
      )}

      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Movimentações</h2>
        {pecaId && <Link href="/estoque" className="text-sm text-primary hover:underline">Ver todas</Link>}
      </div>
      <Tabela>
        <thead>
          <tr>
            <Th>Data</Th>
            <Th>Peça</Th>
            <Th>Tipo</Th>
            <Th className="text-right">Qtd</Th>
            <Th className="text-right">Saldo</Th>
            <Th>Origem</Th>
          </tr>
        </thead>
        <tbody>
          {movs.itens.length === 0 && (
            <tr>
              <Td className="text-muted">Nenhuma movimentação.</Td>
            </tr>
          )}
          {movs.itens.map((m) => (
            <tr key={m.id}>
              <Td className="whitespace-nowrap">{dataHoraBR(m.data)}</Td>
              <Td>{m.peca.codigo} — {m.peca.descricao}</Td>
              <Td><Badge tom={m.tipo === 'saida_os' ? 'alerta' : 'neutro'}>{TIPO[m.tipo]}</Badge></Td>
              <Td className="text-right">{Number(m.qtd) > 0 ? '+' : ''}{num(m.qtd)}</Td>
              <Td className={`text-right ${Number(m.saldoApos) < 0 ? 'text-danger' : ''}`}>
                {num(m.saldoApos)} {m.peca.unidade}
              </Td>
              <Td className="text-sm">
                {m.os ? <Link href={`/os/${m.os.id}`} className="font-mono text-primary hover:underline">{m.os.numero}</Link> : m.motivo}
                <span className="block text-xs text-muted">{m.usuarioNome}</span>
              </Td>
            </tr>
          ))}
        </tbody>
      </Tabela>
    </div>
  );
}
