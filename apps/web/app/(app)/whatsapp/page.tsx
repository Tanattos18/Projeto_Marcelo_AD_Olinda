import Link from 'next/link';
import type { Pagina } from '@refrigeracao/shared';
import { api } from '@/lib/api';
import { dataHoraBR } from '@/lib/formato';
import { enviarMensagemAction, novaConversaAction, recebidaAction } from './actions';
import { Form } from '@/components/form';
import { Card, Input } from '@/components/ui';

type Mensagem = { id: string; direcao: 'saida' | 'entrada'; corpo: string; enviadoEm: string; documentoTipo: string | null };
type Conversa = { id: string; telefone: string; ultimaEm: string; cliente: { id: string; nome: string } | null; mensagens: Mensagem[] };

const fone = (t: string) => t.replace(/^55(\d{2})(\d{4,5})(\d{4})$/, '($1) $2-$3');
const area = 'w-full rounded-md border border-border bg-white px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-primary';

/** Inbox compartilhado (RF-REF-025). No modo manual o envio é concluído no WhatsApp do atendente. */
export default async function WhatsAppPage({ searchParams }: { searchParams: Promise<{ c?: string; q?: string }> }) {
  const { c, q = '' } = await searchParams;
  const [lista, modo] = await Promise.all([
    api<Pagina<Conversa>>(`/whatsapp/conversas?${new URLSearchParams({ q, porPagina: '50' })}`),
    api<{ provider: string }>('/whatsapp/modo'),
  ]);
  const atual = c ? await api<Conversa>(`/whatsapp/conversas/${c}`) : null;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">WhatsApp</h1>
        {modo.provider === 'manual' && (
          <p className="text-sm text-muted">Modo manual: o sistema monta a mensagem e abre o WhatsApp; respostas do cliente podem ser registradas aqui.</p>
        )}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="space-y-3 p-4">
          <form className="flex gap-2">
            <Input name="q" defaultValue={q} placeholder="Cliente ou telefone" aria-label="Buscar conversa" />
          </form>
          <ul className="divide-y divide-border">
            {lista.itens.length === 0 && <li className="py-2 text-sm text-muted">Nenhuma conversa.</li>}
            {lista.itens.map((v) => (
              <li key={v.id}>
                <Link href={`/whatsapp?c=${v.id}`} className={`block rounded-md px-2 py-2 text-sm ${v.id === c ? 'bg-primary-soft' : 'hover:bg-slate-50'}`}>
                  <span className="font-medium">{v.cliente?.nome ?? fone(v.telefone)}</span>
                  <span className="block truncate text-xs text-muted">{v.mensagens[0]?.corpo.split('\n')[0] ?? '—'}</span>
                  <span className="text-xs text-muted">{dataHoraBR(v.ultimaEm)}</span>
                </Link>
              </li>
            ))}
          </ul>
          <details>
            <summary className="cursor-pointer text-sm text-primary">Nova conversa</summary>
            <Form action={novaConversaAction} enviar="Abrir" className="mt-2 flex gap-2">
              <Input name="telefone" required placeholder="(62) 99999-0000" aria-label="Telefone" />
            </Form>
          </details>
        </Card>

        <Card className="space-y-4 lg:col-span-2">
          {!atual ? (
            <p className="text-sm text-muted">Escolha uma conversa.</p>
          ) : (
            <>
              <div>
                <h2 className="font-medium">{atual.cliente?.nome ?? 'Contato'}</h2>
                <p className="text-sm text-muted">
                  {fone(atual.telefone)}
                  {atual.cliente && <> · <Link href={`/clientes/${atual.cliente.id}`} className="text-primary hover:underline">ficha do cliente</Link></>}
                </p>
              </div>
              <ul className="max-h-[50vh] space-y-2 overflow-y-auto">
                {atual.mensagens.map((m) => (
                  <li key={m.id} className={`max-w-[85%] rounded-lg px-3 py-2 text-sm ${m.direcao === 'saida' ? 'ml-auto bg-emerald-50' : 'bg-slate-100'}`}>
                    <p className="whitespace-pre-wrap break-words">{m.corpo}</p>
                    <p className="mt-1 text-right text-xs text-muted">{dataHoraBR(m.enviadoEm)}</p>
                  </li>
                ))}
              </ul>
              <Form action={enviarMensagemAction} enviar="Gerar mensagem" limpar>
                <input type="hidden" name="conversaId" value={atual.id} />
                <textarea name="corpo" required rows={2} placeholder="Mensagem" aria-label="Mensagem" className={area} />
              </Form>
              <details>
                <summary className="cursor-pointer text-sm text-muted">Registrar resposta do cliente</summary>
                <Form action={recebidaAction} enviar="Registrar" limpar className="mt-2 space-y-2">
                  <input type="hidden" name="conversaId" value={atual.id} />
                  <textarea name="corpo" required rows={2} placeholder="O que o cliente respondeu" aria-label="Resposta do cliente" className={area} />
                </Form>
              </details>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
