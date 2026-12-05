import Link from 'next/link';
import { api } from '@/lib/api';
import { carregarCatalogo } from '@/lib/catalogo';
import { diasAFrente } from '@/lib/formato';
import { criarOrcamentoAction } from '../actions';
import { Form } from '@/components/form';
import { ItensEditor } from '@/components/itens-editor';
import { Campo, Card } from '@/components/ui';

export default async function NovoOrcamentoPage({ searchParams }: { searchParams: Promise<{ chamadoId: string }> }) {
  const { chamadoId } = await searchParams;
  const [chamado, cat] = await Promise.all([
    api<{ id: string; numero: string; descricao: string; cliente: { nome: string } }>(`/chamados/${chamadoId}`),
    carregarCatalogo(),
  ]);
  return (
    <div className="space-y-6">
      <div>
        <Link href={`/chamados/${chamado.id}`} className="text-sm text-primary hover:underline">← {chamado.numero}</Link>
        <h1 className="text-2xl font-semibold">Novo orçamento</h1>
        <p className="text-sm text-muted">{chamado.cliente.nome} — {chamado.descricao}</p>
      </div>
      <Card>
        <Form action={criarOrcamentoAction} enviar="Criar orçamento">
          <input type="hidden" name="chamadoId" value={chamado.id} />
          <ItensEditor servicos={cat.servicos} pecas={cat.pecas} inicial={[]} />
          <div className="grid gap-4 sm:grid-cols-3">
            <Campo nome="validade" label="Válido até" type="date" valor={diasAFrente(15)} required />
            <Campo nome="observacoes" label="Observações (aparecem no PDF)" className="sm:col-span-2" />
          </div>
        </Form>
      </Card>
    </div>
  );
}
