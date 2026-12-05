import type { Pagina, UsuarioPublico } from '@refrigeracao/shared';
import { api } from '@/lib/api';
import { brl, pode } from '@/lib/formato';
import { alterarServicoAction, criarServicoAction } from '../cadastros-actions';
import { Form } from '@/components/form';
import { Badge, Button, Campo, Card, Input, Tabela, Td, Th } from '@/components/ui';

type Servico = { id: string; codigo: string; descricao: string; preco: string; custo: string; ativo: boolean };

function Campos({ s }: { s?: Servico }) {
  return (
    <div className="grid gap-4 sm:grid-cols-4">
      <Campo nome="codigo" label="Código" valor={s?.codigo} required />
      <Campo nome="descricao" label="Descrição" valor={s?.descricao} required className="sm:col-span-3" />
      <Campo nome="preco" label="Preço (R$)" valor={s?.preco} required inputMode="decimal" />
      <Campo nome="custo" label="Custo (R$)" valor={s?.custo} required inputMode="decimal" />
    </div>
  );
}

export default async function ServicosPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = '' } = await searchParams;
  const [eu, { itens }] = await Promise.all([
    api<UsuarioPublico>('/auth/me'),
    api<Pagina<Servico>>(`/servicos?${new URLSearchParams({ q, situacao: 'todos', porPagina: '100' })}`),
  ]);
  const editor = pode(eu.perfil, 'servicos');

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Serviços</h1>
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
          </tr>
        </thead>
        <tbody>
          {itens.length === 0 && (
            <tr>
              <Td className="text-muted">Nenhum serviço cadastrado.</Td>
            </tr>
          )}
          {itens.map((s) => (
            <tr key={s.id}>
              <Td className="font-mono text-xs">{s.codigo}</Td>
              <Td>
                {editor ? (
                  <details>
                    <summary className="cursor-pointer text-primary">{s.descricao}</summary>
                    <div className="mt-3 w-[min(80vw,560px)]">
                      <Form action={alterarServicoAction} enviar="Salvar">
                        <input type="hidden" name="id" value={s.id} />
                        <Campos s={s} />
                        <label className="flex items-center gap-2 text-sm">
                          <input type="checkbox" name="ativo" defaultChecked={s.ativo} className="h-4 w-4 accent-primary" /> Ativo
                        </label>
                      </Form>
                    </div>
                  </details>
                ) : (
                  s.descricao
                )}
                {!s.ativo && <Badge tom="inativo">inativo</Badge>}
              </Td>
              <Td className="text-right">{brl(s.preco)}</Td>
              <Td className="text-right text-muted">{brl(s.custo)}</Td>
            </tr>
          ))}
        </tbody>
      </Tabela>

      {editor && (
        <Card>
          <h2 className="mb-4 font-medium">Novo serviço</h2>
          <Form action={criarServicoAction} limpar enviar="Criar serviço">
            <Campos />
          </Form>
        </Card>
      )}
    </div>
  );
}
