import { brl, dataHoraBR } from '@/lib/formato';
import { atualizarNfseAction, cancelarNfseAction } from '@/app/(app)/nfse/actions';
import { Form } from './form';
import { Badge, Input } from './ui';
import { EnviarWhatsApp } from './enviar-whatsapp';

export type Nota = {
  id: string;
  numero: string | null;
  status: string;
  valor: string;
  provider: string;
  emitidaEm: string | null;
  mensagemErro: string | null;
  canceladaMotivo: string | null;
  xmlUrl: string | null;
  pdfUrl: string | null;
  osId: string | null;
};

const TOM: Record<string, 'neutro' | 'alerta' | 'inativo'> = { autorizada: 'neutro', processando: 'alerta', erro: 'inativo', cancelada: 'inativo' };

/** Uma NFS-e com links de XML/PDF (CA-REF-005), atualizar e cancelar (gestor). */
export function NotaFiscal({ n, podeCancelar }: { n: Nota; podeCancelar: boolean }) {
  return (
    <div className="space-y-2 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">NFS-e {n.numero ?? '(sem número)'}</span>
        <Badge tom={TOM[n.status]}>{n.status}</Badge>
        {n.provider === 'simulado' && <Badge tom="alerta">simulada</Badge>}
        <span className="text-muted">{brl(n.valor)} · {dataHoraBR(n.emitidaEm)}</span>
      </div>
      {n.mensagemErro && <p className="text-danger">{n.mensagemErro}</p>}
      {n.canceladaMotivo && <p className="text-muted">Cancelada: {n.canceladaMotivo}</p>}
      <div className="flex flex-wrap gap-3">
        {n.pdfUrl && <a className="text-primary hover:underline" target="_blank" href={`/arquivos/nfse/${n.id}/pdf`}>PDF</a>}
        {n.xmlUrl && <a className="text-primary hover:underline" target="_blank" href={`/arquivos/nfse/${n.id}/xml`}>XML</a>}
        {(n.status === 'processando' || n.status === 'erro') && (
          <Form action={atualizarNfseAction} enviar="Atualizar situação" className="inline">
            <input type="hidden" name="id" value={n.id} />
            <input type="hidden" name="osId" value={n.osId ?? ''} />
          </Form>
        )}
      </div>
      {n.status === 'autorizada' && n.pdfUrl && <EnviarWhatsApp tipo="nfse" id={n.id} />}
      {podeCancelar && n.status === 'autorizada' && (
        <details>
          <summary className="cursor-pointer text-xs text-danger">Cancelar NFS-e</summary>
          <Form action={cancelarNfseAction} enviar="Cancelar NFS-e" className="mt-2 flex flex-wrap gap-2">
            <input type="hidden" name="id" value={n.id} />
            <input type="hidden" name="osId" value={n.osId ?? ''} />
            <Input name="motivo" required minLength={15} placeholder="Motivo (mín. 15 caracteres)" aria-label="Motivo do cancelamento" className="w-72" />
          </Form>
        </details>
      )}
    </div>
  );
}
