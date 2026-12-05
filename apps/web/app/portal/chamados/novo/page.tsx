import { api } from '@/lib/api';
import { abrirChamadoPortalAction } from '../../actions';
import { Form } from '@/components/form';
import { Card, Label, Select } from '@/components/ui';

type Local = { id: string; apelido: string; equipamentos: { id: string; tipo: string; marca: string | null; capacidade: string | null }[] };

/** RF-REF-027: cliente abre chamado com fotos. */
export default async function AbrirChamadoPortal() {
  const locais = await api<Local[]>('/portal/equipamentos');
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Abrir chamado</h1>
      <Card>
        <Form action={abrirChamadoPortalAction} enviar="Enviar chamado">
          <div className="space-y-1.5">
            <Label htmlFor="equipamentoId">Qual equipamento?</Label>
            <Select id="equipamentoId" name="equipamentoId" defaultValue="">
              <option value="">Não sei / outro</option>
              {locais.map((l) => (
                <optgroup key={l.id} label={l.apelido}>
                  {l.equipamentos.map((e) => (
                    <option key={e.id} value={e.id}>{[e.tipo, e.marca, e.capacidade].filter(Boolean).join(' · ')}</option>
                  ))}
                </optgroup>
              ))}
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="prioridade">Urgência</Label>
            <Select id="prioridade" name="prioridade" defaultValue="media">
              <option value="baixa">Pode esperar</option>
              <option value="media">Normal</option>
              <option value="alta">Urgente</option>
              <option value="urgente">Emergência (parou totalmente)</option>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="descricao">O que está acontecendo?</Label>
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
            <Label htmlFor="arquivos">Fotos (opcional)</Label>
            <input id="arquivos" name="arquivos" type="file" accept="image/*" capture="environment" multiple className="block text-sm" />
          </div>
        </Form>
      </Card>
    </div>
  );
}
