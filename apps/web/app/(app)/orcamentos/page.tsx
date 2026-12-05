import Link from 'next/link';
import type { Pagina } from '@refrigeracao/shared';
import { api } from '@/lib/api';
import { STATUS_ORCAMENTO, brl, dataBR, dataHoraBR } from '@/lib/formato';
import { Badge, Button, Input, Select, Tabela, Td, Th } from '@/components/ui';

type Orcamento = {
  id: string;
  numero: string;
  status: string;
  total: string;
  validade: string;
  criadoEm: string;
  chamado: { numero: string; cliente: { nome: string } };
};

export default async function OrcamentosPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  const { q = '', status = '' } = await searchParams;
  const params = new URLSearchParams({ q, porPagina: '50' });
  if (status) params.set('status', status);
  const { itens } = await api<Pagina<Orcamento>>(`/orcamentos?${params}`);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Orçamentos</h1>
        <p className="text-sm text-muted">Para criar um orçamento, abra o chamado e clique em “Novo orçamento”.</p>
      </div>
      <form className="flex flex-wrap gap-3">
        <Input name="q" defaultValue={q} placeholder="Número, chamado ou cliente" className="max-w-xs" aria-label="Buscar" />
        <Select name="status" defaultValue={status} className="w-44" aria-label="Status">
          <option value="">Status: todos</option>
          {Object.entries(STATUS_ORCAMENTO).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </Select>
        <Button variant="outline">Filtrar</Button>
      </form>
      <Tabela>
        <thead>
          <tr>
            <Th>Número</Th>
            <Th>Cliente / chamado</Th>
            <Th>Status</Th>
            <Th>Validade</Th>
            <Th className="text-right">Total</Th>
          </tr>
        </thead>
        <tbody>
          {itens.length === 0 && (
            <tr>
              <Td className="text-muted">Nenhum orçamento.</Td>
            </tr>
          )}
          {itens.map((o) => (
            <tr key={o.id} className="hover:bg-slate-50">
              <Td className="whitespace-nowrap">
                <Link href={`/orcamentos/${o.id}`} className="font-mono text-xs font-medium text-primary hover:underline">{o.numero}</Link>
                <span className="block text-xs text-muted">{dataHoraBR(o.criadoEm)}</span>
              </Td>
              <Td>
                {o.chamado.cliente.nome}
                <span className="block font-mono text-xs text-muted">{o.chamado.numero}</span>
              </Td>
              <Td>
                <Badge tom={o.status === 'reprovado' ? 'inativo' : o.status === 'aprovado' ? 'neutro' : 'alerta'}>{STATUS_ORCAMENTO[o.status]}</Badge>
              </Td>
              <Td>{dataBR(o.validade)}</Td>
              <Td className="text-right">{brl(o.total)}</Td>
            </tr>
          ))}
        </tbody>
      </Tabela>
    </div>
  );
}
