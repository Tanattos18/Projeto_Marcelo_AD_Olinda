import Link from 'next/link';
import { api } from '@/lib/api';
import { STATUS_CHAMADO, dataBR } from '@/lib/formato';
import { Badge, Button, Card } from '@/components/ui';

type Resumo = { cliente: string; chamadosAbertos: number; orcamentosPendentes: number; notas: number };
type Chamado = { id: string; numero: string; descricao: string; status: string; criadoEm: string; local: { apelido: string } | null };

export default async function PortalInicio() {
  const [r, chamados] = await Promise.all([api<Resumo>('/portal/resumo'), api<Chamado[]>('/portal/chamados')]);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">{r.cliente}</h1>
        <Link href="/portal/chamados/novo"><Button>Abrir chamado</Button></Link>
      </div>
      <div className="grid grid-cols-3 gap-3">
        <Card className="p-4"><p className="text-xs text-muted">Chamados em andamento</p><p className="text-2xl font-semibold">{r.chamadosAbertos}</p></Card>
        <Link href="/portal/orcamentos">
          <Card className={`p-4 ${r.orcamentosPendentes ? 'border-amber-300 bg-amber-50' : ''}`}>
            <p className="text-xs text-muted">Orçamentos para aprovar</p><p className="text-2xl font-semibold">{r.orcamentosPendentes}</p>
          </Card>
        </Link>
        <Card className="p-4"><p className="text-xs text-muted">Notas fiscais</p><p className="text-2xl font-semibold">{r.notas}</p></Card>
      </div>
      <Card className="divide-y divide-border p-0">
        {chamados.length === 0 && <p className="p-6 text-sm text-muted">Nenhum chamado ainda.</p>}
        {chamados.map((c) => (
          <Link key={c.id} href={`/portal/chamados/${c.id}`} className="flex items-start justify-between gap-3 p-4 hover:bg-slate-50">
            <span>
              <span className="font-mono text-xs text-muted">{c.numero} · {dataBR(c.criadoEm)}</span>
              <span className="block text-sm">{c.descricao}</span>
              {c.local && <span className="text-xs text-muted">{c.local.apelido}</span>}
            </span>
            <Badge tom={c.status === 'cancelado' ? 'inativo' : c.status === 'concluido' ? 'neutro' : 'alerta'}>{STATUS_CHAMADO[c.status]}</Badge>
          </Link>
        ))}
      </Card>
    </div>
  );
}
