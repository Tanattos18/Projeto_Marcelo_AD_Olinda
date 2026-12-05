import Link from 'next/link';
import { api } from '@/lib/api';
import { STATUS_CHAMADO, STATUS_ORCAMENTO, STATUS_OS, brl, dataHoraBR } from '@/lib/formato';
import { comentarPortalAction } from '../../actions';
import { Comentarios, type Comentario } from '@/components/comentarios';
import { Badge, Card } from '@/components/ui';

type Detalhe = {
  id: string;
  numero: string;
  descricao: string;
  status: string;
  criadoEm: string;
  encerradoMotivo: string | null;
  local: { apelido: string } | null;
  equipamento: { tipo: string; marca: string | null; modelo: string | null } | null;
  anexos: { id: string; nome: string; contentType: string }[];
  historico: { id: string; statusPara: string; criadoEm: string }[];
  orcamentos: { id: string; numero: string; status: string; total: string }[];
  ordens: { id: string; numero: string; status: string; agendadoPara: string | null; finalizadaEm: string | null; tecnico: string | null }[];
  comentarios: Comentario[];
};

type Evento = { quando: string; texto: string };

/** RF-REF-028: linha do tempo do chamado e da OS, sem notas internas. */
export default async function ChamadoPortal({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await api<Detalhe>(`/portal/chamados/${id}`);
  const eventos: Evento[] = [
    ...c.historico.map((h) => ({ quando: h.criadoEm, texto: `Chamado: ${STATUS_CHAMADO[h.statusPara]}` })),
    ...c.ordens.flatMap((o) => [
      ...(o.agendadoPara ? [{ quando: o.agendadoPara, texto: `Atendimento agendado${o.tecnico ? ` com ${o.tecnico}` : ''} (${o.numero})` }] : []),
      ...(o.finalizadaEm ? [{ quando: o.finalizadaEm, texto: `Serviço concluído (${o.numero})` }] : []),
    ]),
  ].sort((a, b) => a.quando.localeCompare(b.quando));

  return (
    <div className="space-y-4">
      <Link href="/portal" className="text-sm text-primary hover:underline">← Meus chamados</Link>
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="font-mono text-xl font-semibold">{c.numero}</h1>
        <Badge>{STATUS_CHAMADO[c.status]}</Badge>
      </div>
      <Card className="space-y-2 text-sm">
        <p className="whitespace-pre-wrap">{c.descricao}</p>
        {(c.local || c.equipamento) && (
          <p className="text-muted">{[c.local?.apelido, c.equipamento && [c.equipamento.tipo, c.equipamento.marca, c.equipamento.modelo].filter(Boolean).join(' ')].filter(Boolean).join(' · ')}</p>
        )}
        {c.encerradoMotivo && <p className="text-muted">Encerrado: {c.encerradoMotivo}</p>}
        {c.anexos.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {c.anexos.map((a) => (
              <a key={a.id} href={`/arquivos/portal/chamados/${c.id}/anexos/${a.id}`} target="_blank">
                <img src={`/arquivos/portal/chamados/${c.id}/anexos/${a.id}`} alt={a.nome} className="h-20 w-20 rounded-md border border-border object-cover" />
              </a>
            ))}
          </div>
        )}
      </Card>

      {(c.orcamentos.length > 0 || c.ordens.length > 0) && (
        <Card className="space-y-2 text-sm">
          <h2 className="font-medium">Documentos</h2>
          {c.orcamentos.map((o) => (
            <p key={o.id} className="flex flex-wrap items-center justify-between gap-2">
              <span>Orçamento <span className="font-mono">{o.numero}</span> · {brl(o.total)} <Badge>{STATUS_ORCAMENTO[o.status]}</Badge></span>
              <span className="flex gap-3">
                {o.status === 'enviado' && <Link href="/portal/orcamentos" className="text-primary hover:underline">Aprovar / recusar</Link>}
                <a href={`/arquivos/portal/documentos/orcamento/${o.id}`} target="_blank" className="text-primary hover:underline">PDF</a>
              </span>
            </p>
          ))}
          {c.ordens.map((o) => (
            <p key={o.id} className="flex items-center justify-between gap-2">
              <span>Ordem de serviço <span className="font-mono">{o.numero}</span> <Badge>{STATUS_OS[o.status]}</Badge></span>
              {o.status === 'finalizada' && <a href={`/arquivos/portal/documentos/os/${o.id}`} target="_blank" className="text-primary hover:underline">PDF</a>}
            </p>
          ))}
        </Card>
      )}

      <Card>
        <h2 className="mb-3 font-medium">Andamento</h2>
        <ol className="space-y-3 border-l-2 border-border pl-4 text-sm">
          {eventos.map((e, i) => (
            <li key={i}>
              <p className="text-xs text-muted">{dataHoraBR(e.quando)}</p>
              <p>{e.texto}</p>
            </li>
          ))}
        </ol>
      </Card>

      <Comentarios itens={c.comentarios} action={comentarPortalAction} entidadeId={c.id} portal />
    </div>
  );
}
