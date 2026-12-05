import type { Estado } from '@/app/actions';
import { dataHoraBR } from '@/lib/formato';
import { Form } from './form';
import { Badge, Card } from './ui';

export type Comentario = {
  id: string;
  corpo: string;
  autorNome: string;
  autorTipo: 'interno' | 'cliente';
  visivelCliente: boolean;
  criadoEm: string;
};

/** Lista + formulário de comentários (chamado/OS). Interno pode marcar "visível ao cliente". */
export function Comentarios({
  itens,
  action,
  entidadeId,
  portal = false,
}: {
  itens: Comentario[];
  action: (s: Estado, f: FormData) => Promise<Estado>;
  entidadeId: string;
  portal?: boolean;
}) {
  return (
    <Card className="space-y-4">
      <h2 className="font-medium">Comentários</h2>
      {itens.length === 0 && <p className="text-sm text-muted">Nenhum comentário.</p>}
      <ul className="space-y-3">
        {itens.map((c) => (
          <li key={c.id} className={`rounded-md p-3 text-sm ${c.autorTipo === 'cliente' ? 'bg-primary-soft' : 'bg-slate-50'}`}>
            <div className="mb-1 flex flex-wrap items-center gap-2 text-xs text-muted">
              <span className="font-medium text-slate-700">{c.autorNome}</span>
              {c.autorTipo === 'cliente' && <Badge>cliente</Badge>}
              {!portal && c.autorTipo === 'interno' && !c.visivelCliente && <Badge tom="alerta">interno</Badge>}
              <span>{dataHoraBR(c.criadoEm)}</span>
            </div>
            <p className="whitespace-pre-wrap">{c.corpo}</p>
          </li>
        ))}
      </ul>
      <Form action={action} enviar="Comentar" limpar>
        <input type="hidden" name="id" value={entidadeId} />
        <textarea
          name="corpo"
          required
          rows={2}
          aria-label="Novo comentário"
          className="w-full rounded-md border border-border bg-white px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-primary"
        />
        {!portal && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="visivelCliente" className="h-4 w-4 accent-primary" /> Visível para o cliente no portal
          </label>
        )}
      </Form>
    </Card>
  );
}
