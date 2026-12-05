import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { api } from '@/lib/api';
import { STATUS_OS, horaBR } from '@/lib/formato';
import { Badge, Button, Card, Input } from '@/components/ui';

type OsAgenda = {
  id: string;
  numero: string;
  status: string;
  agendadoPara: string;
  agendadoAte: string;
  chamado: { numero: string; cliente: { nome: string }; local: { apelido: string; enderecoJson: { bairro: string } } | null };
};
type Agenda = {
  tecnicos: { id: string; especialidades: string[]; usuario: { nome: string }; ordens: OsAgenda[] }[];
  semAgenda: { id: string; numero: string; chamado: { numero: string; cliente: { nome: string } } }[];
};

const hojeGoiania = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
const somaDias = (data: string, n: number) => new Date(new Date(`${data}T12:00:00Z`).getTime() + n * 86_400_000).toISOString().slice(0, 10);
const COR: Record<string, string> = {
  agendada: 'border-l-primary bg-primary-soft',
  em_execucao: 'border-l-amber-500 bg-amber-50',
  finalizada: 'border-l-emerald-600 bg-emerald-50',
};

/** Agenda do dia por técnico (RF-REF-019). */
export default async function AgendaPage({ searchParams }: { searchParams: Promise<{ data?: string }> }) {
  const { data = hojeGoiania() } = await searchParams;
  const ag = await api<Agenda>(`/agenda?data=${data}`);
  const titulo = new Date(`${data}T12:00:00Z`).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long', timeZone: 'UTC' });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Agenda</h1>
          <p className="text-sm text-muted first-letter:uppercase">{titulo}</p>
        </div>
        <div className="flex items-center gap-2">
          <Link href={`/agenda?data=${somaDias(data, -1)}`} aria-label="Dia anterior"><Button variant="outline" className="px-2"><ChevronLeft className="h-4 w-4" /></Button></Link>
          <form className="flex gap-2">
            <Input type="date" name="data" defaultValue={data} aria-label="Data" className="w-40" />
            <Button variant="outline">Ir</Button>
          </form>
          <Link href={`/agenda?data=${somaDias(data, 1)}`} aria-label="Próximo dia"><Button variant="outline" className="px-2"><ChevronRight className="h-4 w-4" /></Button></Link>
        </div>
      </div>

      {ag.tecnicos.length === 0 && <Card className="text-sm text-muted">Nenhum técnico ativo cadastrado.</Card>}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {ag.tecnicos.map((t) => (
          <Card key={t.id} className="space-y-3 p-4">
            <div>
              <h2 className="font-medium">{t.usuario.nome}</h2>
              <p className="text-xs text-muted">{t.ordens.length} OS · {t.especialidades.join(', ') || 'sem especialidades'}</p>
            </div>
            {t.ordens.length === 0 && <p className="text-sm text-muted">Livre.</p>}
            <ul className="space-y-2">
              {t.ordens.map((o) => (
                <li key={o.id}>
                  <Link href={`/os/${o.id}`} className={`block rounded-md border-l-4 px-3 py-2 text-sm hover:opacity-80 ${COR[o.status] ?? 'bg-slate-50'}`}>
                    <span className="font-medium">{horaBR(o.agendadoPara)}–{horaBR(o.agendadoAte)}</span> · <span className="font-mono text-xs">{o.numero}</span>
                    <span className="block">{o.chamado.cliente.nome}</span>
                    <span className="flex items-center justify-between text-xs text-muted">
                      {o.chamado.local ? `${o.chamado.local.apelido} · ${o.chamado.local.enderecoJson.bairro}` : ''}
                      <Badge>{STATUS_OS[o.status]}</Badge>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>

      {ag.semAgenda.length > 0 && (
        <Card>
          <h2 className="mb-2 font-medium">OS aguardando agendamento</h2>
          <ul className="divide-y divide-border text-sm">
            {ag.semAgenda.map((o) => (
              <li key={o.id} className="flex justify-between py-2">
                <Link href={`/os/${o.id}`} className="font-mono text-primary hover:underline">{o.numero}</Link>
                <span className="text-muted">{o.chamado.cliente.nome} · {o.chamado.numero}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
