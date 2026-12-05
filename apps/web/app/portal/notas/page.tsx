import { api } from '@/lib/api';
import { brl, dataBR } from '@/lib/formato';
import { Badge, Card } from '@/components/ui';

type Nota = { id: string; numero: string | null; status: string; valor: string; emitidaEm: string | null; pdfUrl: string | null; os: { numero: string } | null };

export default async function NotasPortal() {
  const notas = await api<Nota[]>('/portal/nfse');
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Notas fiscais</h1>
      <Card className="divide-y divide-border p-0">
        {notas.length === 0 && <p className="p-6 text-sm text-muted">Nenhuma nota fiscal.</p>}
        {notas.map((n) => (
          <div key={n.id} className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
            <span>
              NFS-e {n.numero} · {brl(n.valor)} · {dataBR(n.emitidaEm)}
              {n.os && <span className="text-muted"> · {n.os.numero}</span>} <Badge tom={n.status === 'cancelada' ? 'inativo' : 'neutro'}>{n.status}</Badge>
            </span>
            {n.pdfUrl && <a href={`/arquivos/portal/documentos/nfse/${n.id}`} target="_blank" className="text-primary hover:underline">Baixar PDF</a>}
          </div>
        ))}
      </Card>
    </div>
  );
}
