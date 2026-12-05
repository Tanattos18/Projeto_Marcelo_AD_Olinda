import Link from 'next/link';
import type { UsuarioPublico } from '@refrigeracao/shared';
import { api } from '@/lib/api';
import { carregarCatalogo } from '@/lib/catalogo';
import { STATUS_OS, brl, dataBR, dataHoraBR, diasAFrente, isoParaLocal, pode } from '@/lib/formato';
import { faturarAction } from '../../financeiro/actions';
import { emitirNfseOsAction } from '../../nfse/actions';
import { NotaFiscal, type Nota } from '@/components/nfse-card';
import { EnviarWhatsApp } from '@/components/enviar-whatsapp';
import {
  agendarOsAction, assinaturaOsAction, cancelarOsAction, checklistOsAction, finalizarOsAction, fotosOsAction, iniciarOsAction, itensOsAction,
  laudoOsAction, reabrirOsAction, autorizarEstoqueAction,
} from '../actions';
import { FileDown } from 'lucide-react';
import { AssinaturaPad } from '@/components/assinatura-pad';
import { ChecklistEditor, type Resposta } from '@/components/checklist-editor';
import { Form } from '@/components/form';
import { ItensEditor } from '@/components/itens-editor';
import { Badge, Button, Campo, Card, Label, Select, Tabela, Td, Th } from '@/components/ui';

export type Item = { id: string; servicoId?: string; pecaId?: string; descricao: string; qtd: string; precoUnit: string; total: string };
export type OsDet = {
  id: string;
  numero: string;
  status: string;
  agendadoPara: string | null;
  agendadoAte: string | null;
  desconto: string;
  canceladaMotivo: string | null;
  estoqueAutorizadoEm: string | null;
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

type Execucao = {
  diagnostico: string | null;
  solucao: string | null;
  assinada: boolean;
  assinaturaNome: string | null;
  checklist: Resposta[];
  fotos: { id: string; tipo: string; criadoOffline: boolean }[];
  reaberturas: { id: string; motivo: string; criadoEm: string }[];
};
const TIPO_FOTO: Record<string, string> = { antes: 'Antes', depois: 'Depois', laudo: 'Laudo', assinatura: 'Doc. assinado' };

const area = 'w-full rounded-md border border-border bg-white px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-primary';

export default async function OsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [eu, os, ex] = await Promise.all([api<UsuarioPublico>('/auth/me'), api<OsDet>(`/os/${id}`), api<Execucao>(`/os/${id}/execucao`)]);
  const emCampo = os.status === 'em_execucao';
  const verFinanceiro = os.status === 'finalizada' && (pode(eu.perfil, 'financeiro') || eu.perfil === 'atendente');
  const contas = verFinanceiro ? await api<{ id: string; parcelaNum: number; parcelas: number; valor: string; vencimento: string; status: string }[]>(`/os/${id}/contas`) : [];
  const notas = os.status === 'finalizada' && (pode(eu.perfil, 'financeiro') || eu.perfil === 'atendente') ? (await api<{ itens: Nota[] }>(`/nfse?osId=${id}`)).itens : [];
  const faltas = emCampo ? await api<{ pecaId: string; descricao: string; necessario: string; saldo: string }[]>(`/os/${id}/faltas-estoque`) : [];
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

          {(emCampo || os.status === 'finalizada') && (
            <>
              {ex.checklist.length > 0 && (
                <Card>
                  <h2 className="mb-3 font-medium">Checklist</h2>
                  <Form action={checklistOsAction} enviar="Salvar checklist">
                    <input type="hidden" name="id" value={os.id} />
                    <ChecklistEditor inicial={ex.checklist} travado={!emCampo} />
                  </Form>
                </Card>
              )}

              <Card>
                <h2 className="mb-3 font-medium">Laudo</h2>
                <Form action={laudoOsAction} enviar="Salvar laudo">
                  <input type="hidden" name="id" value={os.id} />
                  <label className="block space-y-1.5">
                    <span className="text-sm font-medium text-slate-700">Diagnóstico</span>
                    <textarea name="diagnostico" defaultValue={ex.diagnostico ?? ''} rows={3} disabled={!emCampo} className={area} />
                  </label>
                  <label className="block space-y-1.5">
                    <span className="text-sm font-medium text-slate-700">Solução aplicada</span>
                    <textarea name="solucao" defaultValue={ex.solucao ?? ''} rows={3} disabled={!emCampo} className={area} />
                  </label>
                </Form>
              </Card>

              <Card className="space-y-4">
                <h2 className="font-medium">Fotos</h2>
                {ex.fotos.length === 0 && <p className="text-sm text-muted">Nenhuma foto.</p>}
                <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {ex.fotos.map((f) => (
                    <li key={f.id} className="space-y-1">
                      <a href={`/arquivos/os/${os.id}/fotos/${f.id}`} target="_blank">
                        <img src={`/arquivos/os/${os.id}/fotos/${f.id}`} alt={`Foto ${TIPO_FOTO[f.tipo]}`} className="aspect-square w-full rounded-md border border-border object-cover" />
                      </a>
                      <span className="text-xs text-muted">{TIPO_FOTO[f.tipo]}{f.criadoOffline && ' · offline'}</span>
                    </li>
                  ))}
                </ul>
                {emCampo && (
                  <Form action={fotosOsAction} enviar="Enviar fotos" limpar className="flex flex-wrap items-center gap-3">
                    <input type="hidden" name="id" value={os.id} />
                    <Select name="tipo" defaultValue="antes" className="w-44" aria-label="Tipo da foto">
                      {Object.entries(TIPO_FOTO).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                    </Select>
                    <input name="fotos" type="file" accept="image/*" capture="environment" multiple className="text-sm" aria-label="Fotos" />
                  </Form>
                )}
              </Card>

              <Card className="space-y-3">
                <h2 className="font-medium">Assinatura do cliente</h2>
                {ex.assinada && (
                  <div>
                    <img src={`/arquivos/os/${os.id}/assinatura`} alt="Assinatura do cliente" className="max-h-28 rounded-md border border-border bg-white" />
                    <p className="text-sm text-muted">{ex.assinaturaNome}</p>
                  </div>
                )}
                {emCampo && <AssinaturaPad osId={os.id} action={assinaturaOsAction} />}
              </Card>

              {emCampo && (
                <Card className="space-y-2">
                  <p className="text-sm text-muted">Para finalizar: diagnóstico, solução e assinatura (ou foto do documento assinado).</p>
                  {faltas.length > 0 && (
                    <div className="rounded-md bg-amber-50 p-3 text-sm text-amber-900" role="alert">
                      <b>Estoque insuficiente</b> — {faltas.map((f) => `${f.descricao}: precisa ${f.necessario}, saldo ${f.saldo}`).join('; ')}.
                      {os.estoqueAutorizadoEm ? (
                        ' Baixa autorizada pelo gestor.'
                      ) : pode(eu.perfil, 'cancelarOs') ? (
                        <Form action={autorizarEstoqueAction} enviar="Autorizar baixa (estoque ficará negativo)" className="mt-2">
                          <input type="hidden" name="id" value={os.id} />
                        </Form>
                      ) : (
                        ' Um gestor precisa autorizar.'
                      )}
                    </div>
                  )}
                  <Form action={finalizarOsAction} enviar="Finalizar OS">
                    <input type="hidden" name="id" value={os.id} />
                  </Form>
                </Card>
              )}
            </>
          )}
        </div>

        <div className="space-y-6">
          <a href={`/arquivos/os/${os.id}/pdf`} target="_blank" className="block">
            <Button variant="outline" className="w-full"><FileDown className="h-4 w-4" /> PDF da OS</Button>
          </a>
          {os.status === 'finalizada' && editor && (
            <Card><EnviarWhatsApp tipo="os" id={os.id} /></Card>
          )}

          {verFinanceiro && (
            <Card className="space-y-3">
              <h2 className="font-medium">Faturamento</h2>
              {contas.filter((c) => c.status !== 'cancelada').length > 0 ? (
                <ul className="space-y-1 text-sm">
                  {contas.filter((c) => c.status !== 'cancelada').map((c) => (
                    <li key={c.id} className="flex justify-between">
                      <span>{c.parcelaNum}/{c.parcelas} · {dataBR(c.vencimento)}</span>
                      <span>{brl(c.valor)} <Badge tom={c.status === 'paga' ? 'neutro' : 'alerta'}>{c.status}</Badge></span>
                    </li>
                  ))}
                </ul>
              ) : pode(eu.perfil, 'financeiro') ? (
                <Form action={faturarAction} enviar="Gerar contas a receber">
                  <input type="hidden" name="osId" value={os.id} />
                  <div className="grid grid-cols-2 gap-3">
                    <Campo nome="parcelas" label="Parcelas" type="number" min={1} max={24} valor={1} required />
                    <Campo nome="intervaloDias" label="Intervalo (dias)" type="number" min={1} valor={30} />
                  </div>
                  <Campo nome="primeiroVencimento" label="1º vencimento" type="date" valor={diasAFrente(0)} required />
                </Form>
              ) : (
                <p className="text-sm text-muted">Ainda não faturada.</p>
              )}
            </Card>
          )}

          {os.status === 'finalizada' && (pode(eu.perfil, 'financeiro') || eu.perfil === 'atendente') && (
            <Card className="space-y-3">
              <h2 className="font-medium">Nota fiscal (NFS-e)</h2>
              {notas.map((n) => <NotaFiscal key={n.id} n={n} podeCancelar={pode(eu.perfil, 'cancelarOs')} />)}
              {!notas.some((n) => n.status === 'autorizada' || n.status === 'processando') && pode(eu.perfil, 'financeiro') && (
                <Form action={emitirNfseOsAction} enviar="Emitir NFS-e">
                  <input type="hidden" name="osId" value={os.id} />
                </Form>
              )}
            </Card>
          )}

          {os.status === 'finalizada' && pode(eu.perfil, 'cancelarOs') && (
            <Card>
              <details>
                <summary className="cursor-pointer text-sm font-medium">Reabrir OS</summary>
                <div className="mt-3">
                  <Form action={reabrirOsAction} enviar="Reabrir">
                    <input type="hidden" name="id" value={os.id} />
                    <textarea name="motivo" required minLength={5} rows={2} placeholder="Motivo (obrigatório)" aria-label="Motivo da reabertura" className={area} />
                  </Form>
                </div>
              </details>
            </Card>
          )}
          {ex.reaberturas.length > 0 && (
            <Card className="text-sm">
              <h2 className="mb-2 font-medium">Reaberturas</h2>
              <ul className="space-y-1">
                {ex.reaberturas.map((r) => <li key={r.id}><span className="text-muted">{dataHoraBR(r.criadoEm)}</span> — {r.motivo}</li>)}
              </ul>
            </Card>
          )}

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
