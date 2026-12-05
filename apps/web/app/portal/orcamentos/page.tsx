import { api } from '@/lib/api';
import { STATUS_ORCAMENTO, brl, dataBR, dataHoraBR } from '@/lib/formato';
import { aprovarPortalAction, reprovarPortalAction } from '../actions';
import { Form } from '@/components/form';
import { Badge, Card, Input } from '@/components/ui';

type Orcamento = {
  id: string;
  numero: string;
  status: string;
  subtotal: string;
  desconto: string;
  total: string;
  validade: string;
  aprovadoEm: string | null;
  reprovadoMotivo: string | null;
  chamado: { numero: string; descricao: string };
  itens: { tipo: string; descricao: string; qtd: string; precoUnit: string; total: string }[];
};

/** RF-REF-029: o cliente aprova ou recusa (aprovação formal, registrada com IP e data). */
export default async function OrcamentosPortal() {
  const orcs = await api<Orcamento[]>('/portal/orcamentos');
  const hoje = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Orçamentos</h1>
      {orcs.length === 0 && <Card className="text-sm text-muted">Nenhum orçamento.</Card>}
      {orcs.map((o) => {
        const vencido = o.validade.slice(0, 10) < hoje;
        return (
          <Card key={o.id} className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-medium">
                <span className="font-mono">{o.numero}</span> <Badge tom={o.status === 'enviado' ? 'alerta' : o.status === 'reprovado' ? 'inativo' : 'neutro'}>{STATUS_ORCAMENTO[o.status]}</Badge>
              </h2>
              <a href={`/arquivos/portal/documentos/orcamento/${o.id}`} target="_blank" className="text-sm text-primary hover:underline">Baixar PDF</a>
            </div>
            <p className="text-sm text-muted">{o.chamado.numero} — {o.chamado.descricao}</p>
            <table className="w-full text-sm">
              <tbody>
                {o.itens.map((i, k) => (
                  <tr key={k} className="border-b border-border">
                    <td className="py-1.5">{i.descricao}{Number(i.qtd) !== 1 && ` × ${Number(i.qtd).toLocaleString('pt-BR')}`}</td>
                    <td className="py-1.5 text-right">{brl(i.total)}</td>
                  </tr>
                ))}
                {Number(o.desconto) > 0 && <tr><td className="py-1.5">Desconto</td><td className="text-right">- {brl(o.desconto)}</td></tr>}
                <tr className="font-semibold"><td className="py-1.5">Total</td><td className="text-right">{brl(o.total)}</td></tr>
              </tbody>
            </table>
            <p className="text-xs text-muted">Válido até {dataBR(o.validade)}</p>
            {o.status === 'aprovado' && <p className="text-sm text-emerald-700">Aprovado em {dataHoraBR(o.aprovadoEm)}.</p>}
            {o.reprovadoMotivo && <p className="text-sm text-muted">Recusado: {o.reprovadoMotivo}</p>}
            {o.status === 'enviado' && (vencido ? (
              <p className="text-sm text-danger">Orçamento vencido. Peça uma atualização à empresa.</p>
            ) : (
              <div className="flex flex-wrap items-start gap-4">
                <Form action={aprovarPortalAction} enviar="Aprovar orçamento">
                  <input type="hidden" name="id" value={o.id} />
                  <p className="text-xs text-muted">Ao aprovar, você autoriza o serviço no valor acima.</p>
                </Form>
                <details>
                  <summary className="cursor-pointer pt-2 text-sm text-muted">Recusar</summary>
                  <Form action={reprovarPortalAction} enviar="Recusar orçamento" className="mt-2 space-y-2">
                    <input type="hidden" name="id" value={o.id} />
                    <Input name="motivo" required minLength={5} placeholder="Conte o motivo" aria-label="Motivo da recusa" />
                  </Form>
                </details>
              </div>
            ))}
          </Card>
        );
      })}
    </div>
  );
}
