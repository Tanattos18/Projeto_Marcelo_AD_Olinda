import type { Pagina, UsuarioPublico } from '@refrigeracao/shared';
import { api } from '@/lib/api';
import { brl, num, pode } from '@/lib/formato';
import { alterarPecaAction, criarPecaAction } from '../cadastros-actions';
import { Form } from '@/components/form';
import { Badge, Button, Campo, Card, Input, Tabela, Td, Th } from '@/components/ui';

type Peca = {
  id: string;
  codigo: string;
  descricao: string;
  unidade: string;
  preco: string;
  custo: string;
  estoqueAtual: string;
  estoqueMin: string;
  ativo: boolean;
};

function Campos({ p }: { p?: Peca }) {
  return (
    <div className="grid gap-4 sm:grid-cols-6">
      <Campo nome="codigo" label="Código" valor={p?.codigo} required className="sm:col-span-2" />
      <Campo nome="descricao" label="Descrição" valor={p?.descricao} required className="sm:col-span-4" />
      <Campo nome="unidade" label="Unidade" valor={p?.unidade ?? 'un'} required list="unidades" />
      <Campo nome="preco" label="Preço (R$)" valor={p?.preco} required inputMode="decimal" className="sm:col-span-2" />
      <Campo nome="custo" label="Custo (R$)" valor={p?.custo} required inputMode="decimal" className="sm:col-span-2" />
      <Campo nome="estoqueMin" label="Estoque mínimo" valor={p?.estoqueMin ?? 0} required inputMode="decimal" />
    </div>
  );
}

export default async function PecasPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = '' } = await searchParams;
  const [eu, { itens }] = await Promise.all([
    api<UsuarioPublico>('/auth/me'),
    api<Pagina<Peca>>(`/pecas?${new URLSearchParams({ q, situacao: 'todos', porPagina: '100' })}`),
  ]);
  const editor = pode(eu.perfil, 'pecas');

  return (
    <div className="space-y-6">
      <datalist id="unidades">
        {['un', 'm', 'kg', 'L', 'cx', 'pç'].map((u) => <option key={u} value={u} />)}
      </datalist>
      <h1 className="text-2xl font-semibold">Peças</h1>
      <form className="flex gap-3">
        <Input name="q" defaultValue={q} placeholder="Buscar por código ou descrição" className="max-w-sm" aria-label="Buscar" />
        <Button variant="outline">Buscar</Button>
      </form>

      <Tabela>
        <thead>
          <tr>
            <Th>Código</Th>
            <Th>Descrição</Th>
            <Th className="text-right">Preço</Th>
            <Th className="text-right">Custo</Th>
            <Th className="text-right">Estoque</Th>
          </tr>
        </thead>
        <tbody>
          {itens.length === 0 && (
            <tr>
              <Td className="text-muted">Nenhuma peça cadastrada.</Td>
            </tr>
          )}
          {itens.map((p) => (
            <tr key={p.id}>
              <Td className="font-mono text-xs">{p.codigo}</Td>
              <Td>
                {editor ? (
                  <details>
                    <summary className="cursor-pointer text-primary">{p.descricao}</summary>
                    <div className="mt-3 w-[min(80vw,640px)]">
                      <Form action={alterarPecaAction} enviar="Salvar">
                        <input type="hidden" name="id" value={p.id} />
                        <Campos p={p} />
                        <label className="flex items-center gap-2 text-sm">
                          <input type="checkbox" name="ativo" defaultChecked={p.ativo} className="h-4 w-4 accent-primary" /> Ativo
                        </label>
                      </Form>
                    </div>
                  </details>
                ) : (
                  p.descricao
                )}
                {!p.ativo && <Badge tom="inativo">inativo</Badge>}
              </Td>
              <Td className="text-right">{brl(p.preco)}</Td>
              <Td className="text-right text-muted">{brl(p.custo)}</Td>
              <Td className="text-right whitespace-nowrap">
                {num(p.estoqueAtual)} {p.unidade}{' '}
                {Number(p.estoqueAtual) < Number(p.estoqueMin) && <Badge tom="alerta">abaixo do mínimo ({num(p.estoqueMin)})</Badge>}
              </Td>
            </tr>
          ))}
        </tbody>
      </Tabela>
      <p className="text-xs text-muted">O estoque atual muda pelas movimentações de estoque (entrada, baixa por OS, ajuste).</p>

      {editor && (
        <Card>
          <h2 className="mb-4 font-medium">Nova peça</h2>
          <Form action={criarPecaAction} limpar enviar="Criar peça">
            <Campos />
          </Form>
        </Card>
      )}
    </div>
  );
}
