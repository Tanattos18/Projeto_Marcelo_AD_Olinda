import type { UsuarioPublico } from '@refrigeracao/shared';
import { api } from '@/lib/api';
import { pode } from '@/lib/formato';
import { alterarModeloAction, criarModeloAction } from '../cadastros-actions';
import { Form } from '@/components/form';
import { Badge, Campo, Card } from '@/components/ui';

type Modelo = { id: string; nome: string; itens: string[]; ativo: boolean; servicos: { id: string; codigo: string; descricao: string }[] };
const area = 'w-full rounded-md border border-border bg-white px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-primary';

function Campos({ m }: { m?: Modelo }) {
  return (
    <>
      <Campo nome="nome" label="Nome do modelo" valor={m?.nome} required placeholder="ex.: Manutenção preventiva split" />
      <label className="block space-y-1.5">
        <span className="text-sm font-medium text-slate-700">Itens do checklist (um por linha)</span>
        <textarea name="itens" defaultValue={m?.itens.join('\n')} rows={6} required className={area} />
      </label>
    </>
  );
}

/** Modelos de checklist; o vínculo com o serviço é feito no cadastro de Serviços (RF-REF-015). */
export default async function ChecklistsPage() {
  const [eu, modelos] = await Promise.all([api<UsuarioPublico>('/auth/me'), api<Modelo[]>('/checklist-modelos')]);
  const editor = pode(eu.perfil, 'checklists');
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Modelos de checklist</h1>
        <p className="text-sm text-muted">Ligue cada modelo a um ou mais serviços (em Serviços). A OS monta o checklist a partir dos serviços dela.</p>
      </div>
      {modelos.map((m) => (
        <Card key={m.id} className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-medium">{m.nome}</h2>
            {!m.ativo && <Badge tom="inativo">inativo</Badge>}
            {m.servicos.map((s) => <Badge key={s.id}>{s.codigo}</Badge>)}
          </div>
          {editor ? (
            <details>
              <summary className="cursor-pointer text-sm text-primary">{m.itens.length} itens — editar</summary>
              <div className="mt-3">
                <Form action={alterarModeloAction} enviar="Salvar">
                  <input type="hidden" name="id" value={m.id} />
                  <Campos m={m} />
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" name="ativo" defaultChecked={m.ativo} className="h-4 w-4 accent-primary" /> Ativo
                  </label>
                </Form>
              </div>
            </details>
          ) : (
            <ul className="list-disc pl-5 text-sm">{m.itens.map((i) => <li key={i}>{i}</li>)}</ul>
          )}
        </Card>
      ))}
      {editor && (
        <Card>
          <h2 className="mb-3 font-medium">Novo modelo</h2>
          <Form action={criarModeloAction} enviar="Criar modelo" limpar>
            <Campos />
          </Form>
        </Card>
      )}
    </div>
  );
}
