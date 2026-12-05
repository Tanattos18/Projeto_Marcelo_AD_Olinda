import Link from 'next/link';
import { formatarCpfCnpj, type Pagina } from '@refrigeracao/shared';
import { api } from '@/lib/api';
import { ORIGEM, PRIORIDADE } from '@/lib/formato';
import { criarChamadoAction } from '../actions';
import { Form } from '@/components/form';
import { Button, Card, Input, Label, Select } from '@/components/ui';

type ClienteDet = {
  id: string;
  nome: string;
  cpfCnpj: string;
  locais: { id: string; apelido: string; ativo: boolean; equipamentos: { id: string; tipo: string; marca: string | null; capacidade: string | null; ativo: boolean }[] }[];
};

/** Passo 1: escolher o cliente. Passo 2 (com ?clienteId): dados do chamado com locais/equipamentos daquele cliente. */
export default async function NovoChamadoPage({ searchParams }: { searchParams: Promise<{ clienteId?: string; q?: string }> }) {
  const { clienteId, q = '' } = await searchParams;

  if (!clienteId) {
    const { itens } = q
      ? await api<Pagina<{ id: string; nome: string; cpfCnpj: string }>>(`/clientes?${new URLSearchParams({ q, porPagina: '20' })}`)
      : { itens: [] };
    return (
      <div className="space-y-6">
        <div>
          <Link href="/chamados" className="text-sm text-primary hover:underline">← Chamados</Link>
          <h1 className="text-2xl font-semibold">Abrir chamado</h1>
        </div>
        <Card className="space-y-4">
          <h2 className="font-medium">1. Cliente</h2>
          <form className="flex gap-3">
            <Input name="q" defaultValue={q} placeholder="Nome ou CPF/CNPJ do cliente" autoFocus className="max-w-sm" aria-label="Buscar cliente" />
            <Button variant="outline">Buscar</Button>
          </form>
          <ul className="divide-y divide-border">
            {itens.map((c) => (
              <li key={c.id}>
                <Link href={`/chamados/novo?clienteId=${c.id}`} className="flex justify-between py-2 text-sm hover:text-primary">
                  <span className="font-medium">{c.nome}</span>
                  <span className="font-mono text-xs text-muted">{c.cpfCnpj}</span>
                </Link>
              </li>
            ))}
          </ul>
          {q && itens.length === 0 && (
            <p className="text-sm text-muted">
              Nenhum cliente encontrado. <Link href="/clientes/novo" className="text-primary hover:underline">Cadastrar cliente</Link>
            </p>
          )}
        </Card>
      </div>
    );
  }

  const c = await api<ClienteDet>(`/clientes/${clienteId}`);
  const locais = c.locais.filter((l) => l.ativo);
  return (
    <div className="space-y-6">
      <div>
        <Link href="/chamados/novo" className="text-sm text-primary hover:underline">← Trocar cliente</Link>
        <h1 className="text-2xl font-semibold">Abrir chamado</h1>
        <p className="text-sm text-muted">
          {c.nome} · {formatarCpfCnpj(c.cpfCnpj)}
        </p>
      </div>
      <Card>
        <Form action={criarChamadoAction} enviar="Abrir chamado">
          <input type="hidden" name="clienteId" value={c.id} />
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="equipamentoId">Local / equipamento</Label>
              <Select id="equipamentoId" name="equipamentoId" defaultValue="">
                <option value="">Não informado</option>
                {locais.map((l) => (
                  <optgroup key={l.id} label={l.apelido}>
                    {l.equipamentos.filter((e) => e.ativo).map((e) => (
                      <option key={e.id} value={e.id}>
                        {[e.tipo, e.marca, e.capacidade].filter(Boolean).join(' · ')}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="localId">Local (se não escolheu equipamento)</Label>
              <Select id="localId" name="localId" defaultValue="">
                <option value="">Não informado</option>
                {locais.map((l) => <option key={l.id} value={l.id}>{l.apelido}</option>)}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="prioridade">Prioridade</Label>
              <Select id="prioridade" name="prioridade" defaultValue="media">
                {Object.entries(PRIORIDADE).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="origem">Origem</Label>
              <Select id="origem" name="origem" defaultValue="telefone">
                {Object.entries(ORIGEM).filter(([v]) => v !== 'portal').map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="descricao">Descrição do problema</Label>
            <textarea
              id="descricao"
              name="descricao"
              required
              minLength={5}
              rows={4}
              className="w-full rounded-md border border-border bg-white px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-primary"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="arquivos">Fotos / anexos (opcional)</Label>
            <input id="arquivos" name="arquivos" type="file" multiple accept="image/*,application/pdf" className="block text-sm" />
          </div>
        </Form>
      </Card>
    </div>
  );
}
