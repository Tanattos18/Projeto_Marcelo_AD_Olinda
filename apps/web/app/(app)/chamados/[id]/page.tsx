import Link from 'next/link';
import { Paperclip } from 'lucide-react';
import type { Pagina, UsuarioPublico } from '@refrigeracao/shared';
import { api } from '@/lib/api';
import { ORIGEM, PRIORIDADE, STATUS_CHAMADO, STATUS_ORCAMENTO, STATUS_OS, brl, dataHoraBR, pode } from '@/lib/formato';
import { criarOsDiretaAction } from '../../os/actions';
import { anexarAction, cancelarChamadoAction, comentarChamadoAction, triagemAction } from '../actions';
import { Comentarios, type Comentario } from '@/components/comentarios';
import { Form } from '@/components/form';
import { SlaBadge } from '@/components/sla-badge';
import { Badge, Button, Card, Label, Select } from '@/components/ui';

type Chamado = {
  id: string;
  numero: string;
  descricao: string;
  prioridade: string;
  status: string;
  origem: string;
  criadoEm: string;
  slaVenceEm: string;
  slaHoras: number;
  sla: 'ok' | 'alerta' | 'estourado' | null;
  encerradoMotivo: string | null;
  cliente: { id: string; nome: string; telefone: string | null; email: string | null };
  local: { apelido: string; enderecoJson: { logradouro: string; numero: string; bairro: string; cidade: string }; acesso: string | null } | null;
  equipamento: { tipo: string; marca: string | null; modelo: string | null; capacidade: string | null; serie: string | null } | null;
  anexos: { id: string; nome: string; contentType: string }[];
  historico: { id: string; statusDe: string | null; statusPara: string; prioridadeDe: string | null; prioridadePara: string | null; observacao: string | null; usuarioNome: string | null; criadoEm: string }[];
  comentarios: Comentario[];
};

const PROXIMOS: Record<string, string[]> = {
  aberto: ['aberto', 'em_triagem', 'em_atendimento'],
  em_triagem: ['em_triagem', 'em_atendimento', 'aberto'],
  em_atendimento: ['em_atendimento', 'concluido', 'em_triagem'],
};

const area = 'w-full rounded-md border border-border bg-white px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-primary';

export default async function ChamadoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [eu, c, orcs] = await Promise.all([
    api<UsuarioPublico>('/auth/me'),
    api<Chamado>(`/chamados/${id}`),
    api<Pagina<{ id: string; numero: string; status: string; total: string }>>(`/orcamentos?chamadoId=${id}`),
  ]);
  const ordens = await api<Pagina<{ id: string; numero: string; status: string; agendadoPara: string | null }>>(`/os?chamadoId=${id}`);
  const editor = pode(eu.perfil, 'chamados');
  const aberto = c.status !== 'concluido' && c.status !== 'cancelado';

  return (
    <div className="space-y-6">
      <div>
        <Link href="/chamados" className="text-sm text-primary hover:underline">← Chamados</Link>
        <h1 className="flex flex-wrap items-center gap-2 text-2xl font-semibold">
          <span className="font-mono">{c.numero}</span>
          <Badge>{STATUS_CHAMADO[c.status]}</Badge>
          <Badge tom={c.prioridade === 'urgente' || c.prioridade === 'alta' ? 'alerta' : 'neutro'}>{PRIORIDADE[c.prioridade]}</Badge>
          <SlaBadge sla={c.sla} vence={c.slaVenceEm} />
        </h1>
        <p className="text-sm text-muted">
          Aberto em {dataHoraBR(c.criadoEm)} · origem {ORIGEM[c.origem]} · SLA {c.slaHoras} h
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card className="space-y-3">
            <p className="whitespace-pre-wrap">{c.descricao}</p>
            {c.encerradoMotivo && <p className="text-sm text-danger">Motivo do encerramento: {c.encerradoMotivo}</p>}
            {c.anexos.length > 0 && (
              <ul className="flex flex-wrap gap-3">
                {c.anexos.map((a) => (
                  <li key={a.id}>
                    <a href={`/arquivos/chamados/${c.id}/anexos/${a.id}`} target="_blank" className="flex items-center gap-1 text-sm text-primary hover:underline">
                      {a.contentType.startsWith('image/') ? (
                        <img src={`/arquivos/chamados/${c.id}/anexos/${a.id}`} alt={a.nome} className="h-24 w-24 rounded-md border border-border object-cover" />
                      ) : (
                        <><Paperclip className="h-4 w-4" /> {a.nome}</>
                      )}
                    </a>
                  </li>
                ))}
              </ul>
            )}
            {editor && aberto && (
              <Form action={anexarAction} enviar="Anexar" className="flex flex-wrap items-center gap-3">
                <input type="hidden" name="id" value={c.id} />
                <input name="arquivos" type="file" multiple accept="image/*,application/pdf" className="text-sm" aria-label="Anexos" />
              </Form>
            )}
          </Card>

          <Card className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-medium">Orçamentos</h2>
              {editor && aberto && (
                <Link href={`/orcamentos/novo?chamadoId=${c.id}`}>
                  <Button variant="outline">Novo orçamento</Button>
                </Link>
              )}
            </div>
            {orcs.itens.length === 0 && <p className="text-sm text-muted">Nenhum orçamento.</p>}
            <ul className="divide-y divide-border text-sm">
              {orcs.itens.map((o) => (
                <li key={o.id} className="flex items-center justify-between py-2">
                  <Link href={`/orcamentos/${o.id}`} className="font-mono text-primary hover:underline">{o.numero}</Link>
                  <span className="flex items-center gap-3"><Badge>{STATUS_ORCAMENTO[o.status]}</Badge>{brl(o.total)}</span>
                </li>
              ))}
            </ul>
          </Card>

          <Card className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-medium">Ordens de serviço</h2>
              {editor && aberto && (
                <Form action={criarOsDiretaAction} enviar="Gerar OS sem orçamento" className="flex">
                  <input type="hidden" name="chamadoId" value={c.id} />
                </Form>
              )}
            </div>
            {ordens.itens.length === 0 && <p className="text-sm text-muted">Nenhuma OS. Aprovar um orçamento gera a OS automaticamente.</p>}
            <ul className="divide-y divide-border text-sm">
              {ordens.itens.map((o) => (
                <li key={o.id} className="flex items-center justify-between py-2">
                  <Link href={`/os/${o.id}`} className="font-mono text-primary hover:underline">{o.numero}</Link>
                  <span className="flex items-center gap-3 text-muted">{dataHoraBR(o.agendadoPara)}<Badge>{STATUS_OS[o.status]}</Badge></span>
                </li>
              ))}
            </ul>
          </Card>

          <Comentarios itens={c.comentarios} action={comentarChamadoAction} entidadeId={c.id} />

          <Card>
            <h2 className="mb-3 font-medium">Histórico</h2>
            <ol className="space-y-3 border-l-2 border-border pl-4">
              {c.historico.map((h) => (
                <li key={h.id} className="text-sm">
                  <p className="text-xs text-muted">{dataHoraBR(h.criadoEm)} · {h.usuarioNome ?? 'sistema'}</p>
                  <p>
                    {h.statusDe && h.statusDe !== h.statusPara ? `${STATUS_CHAMADO[h.statusDe]} → ` : ''}
                    <b>{STATUS_CHAMADO[h.statusPara]}</b>
                    {h.prioridadeDe && ` · prioridade ${PRIORIDADE[h.prioridadeDe]} → ${PRIORIDADE[h.prioridadePara!]}`}
                  </p>
                  {h.observacao && <p className="text-muted">{h.observacao}</p>}
                </li>
              ))}
            </ol>
          </Card>
        </div>

        <div className="space-y-6">
          <Card className="space-y-2 text-sm">
            <h2 className="font-medium">Cliente</h2>
            <Link href={`/clientes/${c.cliente.id}`} className="font-medium text-primary hover:underline">{c.cliente.nome}</Link>
            <p className="text-muted">{[c.cliente.telefone, c.cliente.email].filter(Boolean).join(' · ')}</p>
            {c.local && (
              <p>
                <b>{c.local.apelido}</b> — {c.local.enderecoJson.logradouro}, {c.local.enderecoJson.numero}, {c.local.enderecoJson.bairro}
                {c.local.acesso && <span className="block text-muted">Acesso: {c.local.acesso}</span>}
              </p>
            )}
            {c.equipamento && (
              <p>
                {[c.equipamento.tipo, c.equipamento.marca, c.equipamento.modelo, c.equipamento.capacidade].filter(Boolean).join(' · ')}
                {c.equipamento.serie && <span className="block text-muted">Série {c.equipamento.serie}</span>}
              </p>
            )}
          </Card>

          {editor && aberto && (
            <Card>
              <h2 className="mb-3 font-medium">Triagem</h2>
              <Form action={triagemAction} enviar="Atualizar">
                <input type="hidden" name="id" value={c.id} />
                <div className="space-y-1.5">
                  <Label htmlFor="status">Status</Label>
                  <Select id="status" name="status" defaultValue={c.status}>
                    {(PROXIMOS[c.status] ?? [c.status]).map((s) => <option key={s} value={s}>{STATUS_CHAMADO[s]}</option>)}
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="prioridade">Prioridade (recalcula o SLA)</Label>
                  <Select id="prioridade" name="prioridade" defaultValue={c.prioridade}>
                    {Object.entries(PRIORIDADE).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </Select>
                </div>
                <textarea name="observacao" rows={2} placeholder="Observação (opcional)" aria-label="Observação" className={area} />
              </Form>
            </Card>
          )}

          {editor && aberto && (
            <Card>
              <details>
                <summary className="cursor-pointer text-sm font-medium text-danger">Cancelar chamado</summary>
                <div className="mt-3">
                  <Form action={cancelarChamadoAction} enviar="Confirmar cancelamento">
                    <input type="hidden" name="id" value={c.id} />
                    <textarea name="motivo" required minLength={5} rows={2} placeholder="Motivo (obrigatório)" aria-label="Motivo" className={area} />
                  </Form>
                </div>
              </details>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
