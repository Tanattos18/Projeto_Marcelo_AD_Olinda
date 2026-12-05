import Link from 'next/link';
import type { Pagina } from '@refrigeracao/shared';
import { api } from '@/lib/api';
import { STATUS_OS, dataHoraBR } from '@/lib/formato';
import { Badge, Button, Input, Select, Tabela, Td, Th } from '@/components/ui';

type Os = {
  id: string;
  numero: string;
  status: string;
  agendadoPara: string | null;
  chamado: { numero: string; cliente: { nome: string } };
  tecnico: { usuario: { nome: string } } | null;
};

export default async function OsListaPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  const { q = '', status = '' } = await searchParams;
  const params = new URLSearchParams({ q, porPagina: '100' });
  if (status) params.set('status', status);
  const { itens } = await api<Pagina<Os>>(`/os?${params}`);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Ordens de serviço</h1>
        <Link href="/agenda"><Button variant="outline">Ver agenda</Button></Link>
      </div>
      <form className="flex flex-wrap gap-3">
        <Input name="q" defaultValue={q} placeholder="Número ou cliente" className="max-w-xs" aria-label="Buscar" />
        <Select name="status" defaultValue={status} className="w-44" aria-label="Status">
          <option value="">Status: todos</option>
          {Object.entries(STATUS_OS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </Select>
        <Button variant="outline">Filtrar</Button>
      </form>
      <Tabela>
        <thead>
          <tr>
            <Th>Número</Th>
            <Th>Cliente / chamado</Th>
            <Th>Técnico</Th>
            <Th>Agendada para</Th>
            <Th>Status</Th>
          </tr>
        </thead>
        <tbody>
          {itens.length === 0 && (
            <tr><Td className="text-muted">Nenhuma OS.</Td></tr>
          )}
          {itens.map((o) => (
            <tr key={o.id} className="hover:bg-slate-50">
              <Td>
                <Link href={`/os/${o.id}`} className="font-mono text-xs font-medium text-primary hover:underline">{o.numero}</Link>
              </Td>
              <Td>
                {o.chamado.cliente.nome}
                <span className="block font-mono text-xs text-muted">{o.chamado.numero}</span>
              </Td>
              <Td>{o.tecnico?.usuario.nome ?? '—'}</Td>
              <Td>{dataHoraBR(o.agendadoPara)}</Td>
              <Td><Badge tom={o.status === 'cancelada' ? 'inativo' : o.status === 'aberta' ? 'alerta' : 'neutro'}>{STATUS_OS[o.status]}</Badge></Td>
            </tr>
          ))}
        </tbody>
      </Tabela>
    </div>
  );
}
