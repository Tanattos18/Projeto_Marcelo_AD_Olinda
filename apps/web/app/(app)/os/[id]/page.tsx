import Link from 'next/link';
import type { UsuarioPublico } from '@refrigeracao/shared';
import { api } from '@/lib/api';
import { carregarCatalogo } from '@/lib/catalogo';
import { STATUS_OS, brl, dataHoraBR, diasAFrente, isoParaLocal, pode } from '@/lib/formato';
import { agendarOsAction, cancelarOsAction, iniciarOsAction, itensOsAction } from '../actions';
import { Form } from '@/components/form';
import { ItensEditor } from '@/components/itens-editor';
import { Badge, Campo, Card, Label, Select, Tabela, Td, Th } from '@/components/ui';

export type Item = { id: string; servicoId?: string; pecaId?: string; descricao: string; qtd: string; precoUnit: string; total: string };
export type OsDet = {
  id: string;
  numero: string;
  status: string;
  agendadoPara: string | null;
  agendadoAte: string | null;
  desconto: string;
  canceladaMotivo: string | null;
  orcamentoId: string | null;
  chamado: {
    id: string;
    numero: string;
    descricao: string;
    cliente: { id: string; nome: string; telefone: string | null };
    local: { apelido: string; acesso: string | null; enderecoJson: { logradouro: string; numero: string; bairro: string; cidade: string } } | null;
    equipamento: { tipo: string; marca: string | null; modelo: string | null; capacidade: string | null } | null;
  };
  tecnico: { id: string; usuario: { nome: string } } | null;
  itensServico: Item[];
  itensPeca: Item[];
};

const area = 'w-full rounded-md border border-border bg-white px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-primary';

export default async function OsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [eu, os] = await Promise.all([api<UsuarioPublico>('/auth/me'), api<OsDet>(`/os/${id}`)]);
  const editor = pode(eu.perfil, 'chamados');
  const aberta = os.status === 'aberta' || os.status === 'agendada' || os.status === 'em_execucao';
  const [tecnicos, cat] = await Promise.all([
    editor && aberta ? api<{ id: string; ativo: boolean; usuario: { nome: string; ativo: boolean } }[]>('/tecnicos') : [],
    editor && aberta ? carregarCatalogo() : null,
  ]);
  const itens = [...os.itensServico.map((i) => ({ ...i, tipo: 'servico' as const })), ...os.itensPeca.map((i) => ({ ...i, tipo: 'peca' as const }))];
  const subtotal = itens.reduce((s, i) => s + Number(i.total), 0);

  return (
    <div className="space-y-6">
      <div>
        <Link href={`/chamados/${os.chamado.id}`} className="text-sm text-primary hover:underline">← {os.chamado.numero}</Link>
        <h1 className="flex flex-wrap items-center gap-2 text-2xl font-semibold">
          <span className="font-mono">{os.numero}</span>
          <Badge tom={os.status === 'cancelada' ? 'inativo' : os.status === 'aberta' ? 'alerta' : 'neutro'}>{STATUS_OS[os.status]}</Badge>
        </h1>
        <p className="text-sm text-muted">
          {os.chamado.cliente.nome}
          {os.tecnico && ` · ${os.tecnico.usuario.nome}`}
          {os.agendadoPara && ` · ${dataHoraBR(os.agendadoPara)} até ${dataHoraBR(os.agendadoAte).slice(-5)}`}
        </p>
      </div>
      {os.canceladaMotivo && <Card className="text-sm text-danger">Cancelada: {os.canceladaMotivo}</Card>}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card className="space-y-1 text-sm">
            <p className="whitespace-pre-wrap">{os.chamado.descricao}</p>
            {os.chamado.local && (
              <p className="text-muted">
                {os.chamado.local.apelido} — {os.chamado.local.enderecoJson.logradouro}, {os.chamado.local.enderecoJson.numero}, {os.chamado.local.enderecoJson.bairro}
                {os.chamado.local.acesso && ` · Acesso: ${os.chamado.local.acesso}`}
              </p>
            )}
            {os.chamado.equipamento && (
              <p className="text-muted">{[os.chamado.equipamento.tipo, os.chamado.equipamento.marca, os.chamado.equipamento.modelo, os.chamado.equipamento.capacidade].filter(Boolean).join(' · ')}</p>
            )}
          </Card>

          {editor && aberta && cat ? (
            <Card>
              <h2 className="mb-3 font-medium">Serviços e peças</h2>
              <Form action={itensOsAction} enviar="Salvar itens">
                <input type="hidden" name="id" value={os.id} />
                <ItensEditor
                  servicos={cat.servicos}
                  pecas={cat.pecas}
                  descontoInicial={Number(os.desconto).toFixed(2).replace('.', ',')}
                  inicial={itens.map((i) => ({
                    tipo: i.tipo,
                    refId: (i.servicoId ?? i.pecaId)!,
                    qtd: String(Number(i.qtd)).replace('.', ','),
                    precoUnit: Number(i.precoUnit).toFixed(2).replace('.', ','),
                  }))}
                />
              </Form>
            </Card>
          ) : (
            <Tabela>
              <thead>
                <tr><Th>Item</Th><Th className="text-right">Qtd</Th><Th className="text-right">Total</Th></tr>
              </thead>
              <tbody>
                {itens.map((i) => (
                  <tr key={i.id}>
                    <Td>{i.descricao} <Badge>{i.tipo === 'servico' ? 'serviço' : 'peça'}</Badge></Td>
                    <Td className="text-right">{Number(i.qtd).toLocaleString('pt-BR')}</Td>
                    <Td className="text-right">{brl(i.total)}</Td>
                  </tr>
                ))}
                <tr><Td className="font-semibold">Total</Td><Td /><Td className="text-right font-semibold">{brl(subtotal - Number(os.desconto))}</Td></tr>
              </tbody>
            </Tabela>
          )}
        </div>

        <div className="space-y-6">
          {editor && aberta && os.status !== 'em_execucao' && (
            <Card>
              <h2 className="mb-3 font-medium">Agendamento</h2>
              <Form action={agendarOsAction} enviar={os.status === 'agendada' ? 'Reagendar' : 'Agendar'}>
                <input type="hidden" name="id" value={os.id} />
                <div className="space-y-1.5">
                  <Label htmlFor="tecnicoId">Técnico</Label>
                  <Select id="tecnicoId" name="tecnicoId" defaultValue={os.tecnico?.id ?? ''} required>
                    <option value="" disabled>Escolha…</option>
                    {tecnicos.filter((t) => t.ativo && t.usuario.ativo).map((t) => <option key={t.id} value={t.id}>{t.usuario.nome}</option>)}
                  </Select>
                </div>
                <Campo nome="agendadoPara" label="Data e hora" type="datetime-local" valor={isoParaLocal(os.agendadoPara) || `${diasAFrente(1)}T08:00`} required />
                <Campo
                  nome="duracaoMin"
                  label="Duração prevista (min)"
                  type="number"
                  min={15}
                  step={15}
                  valor={os.agendadoPara && os.agendadoAte ? (new Date(os.agendadoAte).getTime() - new Date(os.agendadoPara).getTime()) / 60000 : 120}
                />
              </Form>
            </Card>
          )}

          {os.status === 'agendada' && (
            <Card>
              <Form action={iniciarOsAction} enviar="Iniciar execução">
                <input type="hidden" name="id" value={os.id} />
              </Form>
            </Card>
          )}

          {pode(eu.perfil, 'cancelarOs') && aberta && (
            <Card>
              <details>
                <summary className="cursor-pointer text-sm font-medium text-danger">Cancelar OS</summary>
                <div className="mt-3">
                  <Form action={cancelarOsAction} enviar="Confirmar cancelamento">
                    <input type="hidden" name="id" value={os.id} />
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
