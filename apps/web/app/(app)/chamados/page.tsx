import Link from 'next/link';
import { Plus } from 'lucide-react';
import type { Pagina, UsuarioPublico } from '@refrigeracao/shared';
import { api } from '@/lib/api';
import { PRIORIDADE, STATUS_CHAMADO, dataHoraBR, pode } from '@/lib/formato';
import { SlaBadge } from '@/components/sla-badge';
import { Badge, Button, Input, Select, Tabela, Td, Th } from '@/components/ui';

export type ChamadoResumo = {
  id: string;
  numero: string;
  descricao: string;
  prioridade: string;
  status: string;
  criadoEm: string;
  slaVenceEm: string;
  sla: 'ok' | 'alerta' | 'estourado' | null;
  cliente: { nome: string };
};

const POR_PAGINA = 30;

export default async function ChamadosPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; prioridade?: string; escopo?: string; pagina?: string }>;
}) {
  const { q = '', status = '', prioridade = '', escopo = 'abertos', pagina = '1' } = await searchParams;
  const params = new URLSearchParams({ q, escopo, pagina, porPagina: String(POR_PAGINA) });
  if (status) params.set('status', status);
  if (prioridade) params.set('prioridade', prioridade);
  const [eu, { itens, total }] = await Promise.all([
    api<UsuarioPublico>('/auth/me'),
    api<Pagina<ChamadoResumo>>(`/chamados?${params}`),
  ]);
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const link = (p: number) => `/chamados?${new URLSearchParams({ q, status, prioridade, escopo, pagina: String(p) })}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Chamados</h1>
        {pode(eu.perfil, 'chamados') && (
          <Link href="/chamados/novo">
            <Button>
              <Plus className="h-4 w-4" /> Abrir chamado
            </Button>
          </Link>
        )}
      </div>

      <form className="flex flex-wrap gap-3">
        <Input name="q" defaultValue={q} placeholder="Número, cliente ou descrição" className="max-w-xs" aria-label="Buscar" />
        <Select name="status" defaultValue={status} className="w-44" aria-label="Status">
          <option value="">Status: todos</option>
          {Object.entries(STATUS_CHAMADO).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </Select>
        <Select name="prioridade" defaultValue={prioridade} className="w-44" aria-label="Prioridade">
          <option value="">Prioridade: todas</option>
          {Object.entries(PRIORIDADE).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </Select>
        <Select name="escopo" defaultValue={escopo} className="w-40" aria-label="Escopo">
          <option value="abertos">Em andamento</option>
          <option value="todos">Inclui encerrados</option>
        </Select>
        <Button variant="outline">Filtrar</Button>
      </form>

      <Tabela>
        <thead>
          <tr>
            <Th>Número</Th>
            <Th>Cliente / descrição</Th>
            <Th>Prioridade</Th>
            <Th>Status</Th>
            <Th>SLA</Th>
          </tr>
        </thead>
        <tbody>
          {itens.length === 0 && (
            <tr>
              <Td className="text-muted">Nenhum chamado.</Td>
            </tr>
          )}
          {itens.map((c) => (
            <tr key={c.id} className="hover:bg-slate-50">
              <Td className="whitespace-nowrap">
                <Link href={`/chamados/${c.id}`} className="font-mono text-xs font-medium text-primary hover:underline">
                  {c.numero}
                </Link>
                <span className="block text-xs text-muted">{dataHoraBR(c.criadoEm)}</span>
              </Td>
              <Td>
                <span className="font-medium">{c.cliente.nome}</span>
                <span className="block max-w-md truncate text-xs text-muted">{c.descricao}</span>
              </Td>
              <Td>
                <Badge tom={c.prioridade === 'urgente' || c.prioridade === 'alta' ? 'alerta' : 'neutro'}>
                  {PRIORIDADE[c.prioridade]}
                </Badge>
              </Td>
              <Td>{STATUS_CHAMADO[c.status]}</Td>
              <Td>
                <SlaBadge sla={c.sla} vence={c.slaVenceEm} />
              </Td>
            </tr>
          ))}
        </tbody>
      </Tabela>

      {paginas > 1 && (
        <nav className="flex items-center justify-end gap-3 text-sm" aria-label="Paginação">
          <span className="text-muted">Página {pagina} de {paginas} · {total} chamados</span>
          {+pagina > 1 && <Link className="text-primary hover:underline" href={link(+pagina - 1)}>Anterior</Link>}
          {+pagina < paginas && <Link className="text-primary hover:underline" href={link(+pagina + 1)}>Próxima</Link>}
        </nav>
      )}
    </div>
  );
}
