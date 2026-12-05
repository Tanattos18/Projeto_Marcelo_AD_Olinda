import Link from 'next/link';
import { FileDown } from 'lucide-react';
import type { UsuarioPublico } from '@refrigeracao/shared';
import { api } from '@/lib/api';
import { carregarCatalogo } from '@/lib/catalogo';
import { STATUS_ORCAMENTO, brl, dataBR, dataHoraBR, pode } from '@/lib/formato';
import { aprovarOrcamentoAction, enviarOrcamentoAction, reprovarOrcamentoAction, salvarOrcamentoAction } from '../actions';
import { Form } from '@/components/form';
import { ItensEditor } from '@/components/itens-editor';
import { EnviarWhatsApp } from '@/components/enviar-whatsapp';
import { Badge, Button, Campo, Card, Tabela, Td, Th } from '@/components/ui';

type Orcamento = {
  id: string;
  numero: string;
  status: string;
  subtotal: string;
  desconto: string;
  total: string;
  validade: string;
  observacoes: string | null;
  enviadoEm: string | null;
  aprovadoEm: string | null;
  aprovadoIp: string | null;
  aprovadoVia: string | null;
  reprovadoMotivo: string | null;
  itens: { id: string; tipo: 'servico' | 'peca'; servicoId: string | null; pecaId: string | null; descricao: string; qtd: string; precoUnit: string; total: string }[];
  chamado: { id: string; numero: string; descricao: string; cliente: { id: string; nome: string } };
  os: { id: string; numero: string } | null;
};

const area = 'w-full rounded-md border border-border bg-white px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-primary';

export default async function OrcamentoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [eu, o] = await Promise.all([api<UsuarioPublico>('/auth/me'), api<Orcamento>(`/orcamentos/${id}`)]);
  const editor = pode(eu.perfil, 'chamados');
  const editavel = editor && (o.status === 'rascunho' || o.status === 'enviado');
  const cat = editavel ? await carregarCatalogo() : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href={`/chamados/${o.chamado.id}`} className="text-sm text-primary hover:underline">← {o.chamado.numero}</Link>
          <h1 className="flex flex-wrap items-center gap-2 text-2xl font-semibold">
            <span className="font-mono">{o.numero}</span>
            <Badge tom={o.status === 'reprovado' ? 'inativo' : o.status === 'aprovado' ? 'neutro' : 'alerta'}>{STATUS_ORCAMENTO[o.status]}</Badge>
          </h1>
          <p className="text-sm text-muted">
            {o.chamado.cliente.nome} · válido até {dataBR(o.validade)}
            {o.enviadoEm && ` · enviado em ${dataHoraBR(o.enviadoEm)}`}
          </p>
        </div>
        <a href={`/arquivos/orcamentos/${o.id}/pdf`} target="_blank">
          <Button variant="outline"><FileDown className="h-4 w-4" /> PDF</Button>
        </a>
      </div>

      {o.status === 'aprovado' && (
        <Card className="text-sm">
          Aprovado em <b>{dataHoraBR(o.aprovadoEm)}</b> via {o.aprovadoVia === 'portal' ? 'portal do cliente' : 'aprovação interna'}
          {o.aprovadoIp && ` · IP ${o.aprovadoIp}`}.
          {o.os && (
            <> OS gerada: <Link href={`/os/${o.os.id}`} className="font-mono text-primary hover:underline">{o.os.numero}</Link></>
          )}
        </Card>
      )}
      {o.reprovadoMotivo && <Card className="text-sm text-danger">Reprovado: {o.reprovadoMotivo}</Card>}

      {editavel && cat ? (
        <Card>
          <Form action={salvarOrcamentoAction} enviar="Salvar alterações">
            <input type="hidden" name="id" value={o.id} />
            <ItensEditor
              servicos={cat.servicos}
              pecas={cat.pecas}
              descontoInicial={Number(o.desconto).toFixed(2).replace('.', ',')}
              inicial={o.itens.map((i) => ({
                tipo: i.tipo,
                refId: (i.servicoId ?? i.pecaId)!,
                qtd: String(Number(i.qtd)).replace('.', ','),
                precoUnit: Number(i.precoUnit).toFixed(2).replace('.', ','),
              }))}
            />
            <div className="grid gap-4 sm:grid-cols-3">
              <Campo nome="validade" label="Válido até" type="date" valor={o.validade.slice(0, 10)} required />
              <Campo nome="observacoes" label="Observações (aparecem no PDF)" valor={o.observacoes} className="sm:col-span-2" />
            </div>
          </Form>
        </Card>
      ) : (
        <Tabela>
          <thead>
            <tr>
              <Th>Item</Th>
              <Th className="text-right">Qtd</Th>
              <Th className="text-right">Unitário</Th>
              <Th className="text-right">Total</Th>
            </tr>
          </thead>
          <tbody>
            {o.itens.map((i) => (
              <tr key={i.id}>
                <Td>{i.descricao} <Badge>{i.tipo === 'servico' ? 'serviço' : 'peça'}</Badge></Td>
                <Td className="text-right">{Number(i.qtd).toLocaleString('pt-BR')}</Td>
                <Td className="text-right">{brl(i.precoUnit)}</Td>
                <Td className="text-right">{brl(i.total)}</Td>
              </tr>
            ))}
            {Number(o.desconto) > 0 && (
              <tr><Td>Desconto</Td><Td /><Td /><Td className="text-right">- {brl(o.desconto)}</Td></tr>
            )}
            <tr><Td className="font-semibold">Total</Td><Td /><Td /><Td className="text-right font-semibold">{brl(o.total)}</Td></tr>
          </tbody>
        </Tabela>
      )}

      {editavel && (
        <div className="grid gap-4 md:grid-cols-3">
          <Card className="space-y-3">
            <h2 className="font-medium">Enviar ao cliente</h2>
            <EnviarWhatsApp tipo="orcamento" id={o.id} />
            <details>
              <summary className="cursor-pointer text-xs text-muted">Enviei por outro meio</summary>
              <Form action={enviarOrcamentoAction} enviar="Marcar como enviado" className="mt-2">
                <input type="hidden" name="id" value={o.id} />
              </Form>
            </details>
          </Card>
          <Card>
            <h2 className="mb-2 font-medium">Aprovação interna</h2>
            <p className="mb-3 text-sm text-muted">Cliente aprovou por telefone/presencial. Fica registrado quem aprovou, quando e de onde.</p>
            <Form action={aprovarOrcamentoAction} enviar="Aprovar orçamento">
              <input type="hidden" name="id" value={o.id} />
            </Form>
          </Card>
          <Card>
            <h2 className="mb-2 font-medium text-danger">Reprovar</h2>
            <Form action={reprovarOrcamentoAction} enviar="Reprovar e encerrar chamado">
              <input type="hidden" name="id" value={o.id} />
              <textarea name="motivo" required minLength={5} rows={2} placeholder="Motivo (obrigatório)" aria-label="Motivo" className={area} />
            </Form>
          </Card>
        </div>
      )}
    </div>
  );
}
