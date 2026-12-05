'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { api, mensagemErro } from '@/lib/api';
import type { Estado } from '@/app/actions';

const txt = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
type Envio = { modo: 'link'; link: string; semConsentimento?: boolean } | { modo: 'enviado' };

const resultado = (r: Envio, ok: string): Estado =>
  r.modo === 'link'
    ? {
        ok: `${ok}${r.semConsentimento ? ' Atenção: cliente sem consentimento de comunicação registrado (LGPD).' : ''}`,
        link: r.link,
      }
    : { ok };

/** Envia orçamento/OS/NFS-e: devolve o link do WhatsApp para o usuário concluir o envio. */
export async function enviarDocumentoAction(_: Estado, f: FormData): Promise<Estado> {
  try {
    const r = await api<Envio>('/whatsapp/enviar-documento', {
      method: 'POST',
      body: JSON.stringify({ tipo: txt(f, 'tipo'), id: txt(f, 'id'), mensagem: txt(f, 'mensagem') }),
    });
    revalidatePath('/whatsapp');
    revalidatePath(`/orcamentos/${txt(f, 'id')}`);
    return resultado(r, 'Mensagem pronta e registrada.');
  } catch (e) {
    return { erro: mensagemErro(e) };
  }
}

export async function enviarMensagemAction(_: Estado, f: FormData): Promise<Estado> {
  const id = txt(f, 'conversaId');
  try {
    const r = await api<Envio>(`/whatsapp/conversas/${id}/mensagens`, { method: 'POST', body: JSON.stringify({ corpo: txt(f, 'corpo') }) });
    revalidatePath('/whatsapp');
    return resultado(r, 'Mensagem registrada.');
  } catch (e) {
    return { erro: mensagemErro(e) };
  }
}

export async function recebidaAction(_: Estado, f: FormData): Promise<Estado> {
  try {
    await api(`/whatsapp/conversas/${txt(f, 'conversaId')}/recebida`, { method: 'POST', body: JSON.stringify({ corpo: txt(f, 'corpo') }) });
  } catch (e) {
    return { erro: mensagemErro(e) };
  }
  revalidatePath('/whatsapp');
  return { ok: 'Resposta registrada.' };
}

export async function novaConversaAction(_: Estado, f: FormData): Promise<Estado> {
  let id: string;
  try {
    id = (await api<{ id: string }>('/whatsapp/conversas', { method: 'POST', body: JSON.stringify({ telefone: txt(f, 'telefone') }) })).id;
  } catch (e) {
    return { erro: mensagemErro(e) };
  }
  redirect(`/whatsapp?c=${id}`);
}
