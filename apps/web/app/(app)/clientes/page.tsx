import Link from 'next/link';
import { Plus } from 'lucide-react';
import type { Endereco, Pagina, UsuarioPublico } from '@refrigeracao/shared';
import { api } from '@/lib/api';
import { pode } from '@/lib/formato';
import { Badge, Button, Input, Select, Tabela, Td, Th } from '@/components/ui';

type Cliente = {
  id: string;
  tipo: 'PF' | 'PJ';
  nome: string;
  nomeFantasia: string | null;
  cpfCnpj: string;
  telefone: string | null;
  enderecoJson: Endereco;
  ativo: boolean;
};

const POR_PAGINA = 20;

export default async function ClientesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; situacao?: string; pagina?: string }>;
}) {
  const { q = '', situacao = 'ativos', pagina = '1' } = await searchParams;
  const params = new URLSearchParams({ q, situacao, pagina, porPagina: String(POR_PAGINA) });
  const [eu, { itens, total }] = await Promise.all([
    api<UsuarioPublico>('/auth/me'),
    api<Pagina<Cliente>>(`/clientes?${params}`),
  ]);
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const link = (p: number) => `/clientes?${new URLSearchParams({ q, situacao, pagina: String(p) })}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Clientes</h1>
        {pode(eu.perfil, 'clientes') && (
          <Link href="/clientes/novo">
            <Button>
              <Plus className="h-4 w-4" /> Novo cliente
            </Button>
          </Link>
        )}
      </div>

      <form className="flex flex-wrap gap-3">
        <Input name="q" defaultValue={q} placeholder="Buscar por nome ou CPF/CNPJ" className="max-w-sm" aria-label="Buscar" />
        <Select name="situacao" defaultValue={situacao} className="w-36" aria-label="Situação">
          <option value="ativos">Ativos</option>
          <option value="inativos">Inativos</option>
          <option value="todos">Todos</option>
        </Select>
        <Button variant="outline">Filtrar</Button>
      </form>

      <Tabela>
        <thead>
          <tr>
            <Th>Nome</Th>
            <Th>CPF/CNPJ</Th>
            <Th>Telefone</Th>
            <Th>Cidade</Th>
          </tr>
        </thead>
        <tbody>
          {itens.length === 0 && (
            <tr>
              <Td className="text-muted">Nenhum cliente encontrado.</Td>
            </tr>
          )}
          {itens.map((c) => (
            <tr key={c.id} className="hover:bg-slate-50">
              <Td>
                <Link href={`/clientes/${c.id}`} className="font-medium text-primary hover:underline">
                  {c.nome}
                </Link>
                {c.nomeFantasia && <span className="block text-xs text-muted">{c.nomeFantasia}</span>}
                {!c.ativo && <Badge tom="inativo">inativo</Badge>}
              </Td>
              <Td>
                <Badge>{c.tipo}</Badge> <span className="font-mono text-xs">{c.cpfCnpj}</span>
              </Td>
              <Td>{c.telefone ?? '—'}</Td>
              <Td>
                {c.enderecoJson.cidade}/{c.enderecoJson.uf}
              </Td>
            </tr>
          ))}
        </tbody>
      </Tabela>

      {paginas > 1 && (
        <nav className="flex items-center justify-end gap-3 text-sm" aria-label="Paginação">
          <span className="text-muted">
            Página {pagina} de {paginas} · {total} clientes
          </span>
          {+pagina > 1 && <Link className="text-primary hover:underline" href={link(+pagina - 1)}>Anterior</Link>}
          {+pagina < paginas && <Link className="text-primary hover:underline" href={link(+pagina + 1)}>Próxima</Link>}
        </nav>
      )}
    </div>
  );
}
