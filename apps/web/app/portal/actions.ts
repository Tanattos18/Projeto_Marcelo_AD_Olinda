'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { api, mensagemErro } from '@/lib/api';
import type { Estado } from '@/app/actions';

const txt = (f: FormData, k: string) => String(f.get(k) ?? '').trim();

export async function aceitarConviteAction(_: Estado, f: FormData): Promise<Estado> {
  if (txt(f, 'senha') !== txt(f, 'confirmacao')) return { erro: 'As senhas não conferem.' };
  try {
    await api('/portal-convites/aceitar', {
      method: 'POST',
      body: JSON.stringify({ token: txt(f, 'token'), nome: txt(f, 'nome'), senha: String(f.get('senha') ?? '') }),
    });
  } catch (e) {
    return { erro: mensagemErro(e) };
  }
  redirect('/login?convite=aceito');
}

export async function abrirChamadoPortalAction(_: Estado, f: FormData): Promise<Estado> {
  let id: string;
  try {
    id = (
      await api<{ id: string }>('/portal/chamados', {
        method: 'POST',
        body: JSON.stringify({ descricao: txt(f, 'descricao'), equipamentoId: txt(f, 'equipamentoId'), prioridade: txt(f, 'prioridade') }),
      })
    ).id;
    const fd = new FormData();
    f.getAll('arquivos').forEach((a) => a instanceof File && a.size > 0 && fd.append('arquivos', a));
    if (fd.has('arquivos')) await api(`/portal/chamados/${id}/anexos`, { method: 'POST', body: fd });
  } catch (e) {
    return { erro: mensagemErro(e) };
  }
  redirect(`/portal/chamados/${id}`);
}

export async function comentarPortalAction(_: Estado, f: FormData): Promise<Estado> {
  const id = txt(f, 'id');
  try {
    await api(`/portal/chamados/${id}/comentarios`, { method: 'POST', body: JSON.stringify({ corpo: txt(f, 'corpo') }) });
  } catch (e) {
    return { erro: mensagemErro(e) };
  }
  revalidatePath(`/portal/chamados/${id}`);
  return { ok: 'Comentário enviado.' };
}

export async function aprovarPortalAction(_: Estado, f: FormData): Promise<Estado> {
  try {
    await api(`/portal/orcamentos/${txt(f, 'id')}/aprovar`, { method: 'POST' });
  } catch (e) {
    return { erro: mensagemErro(e) };
  }
  revalidatePath('/portal/orcamentos');
  return { ok: 'Orçamento aprovado. Vamos agendar o atendimento.' };
}

export async function reprovarPortalAction(_: Estado, f: FormData): Promise<Estado> {
  try {
    await api(`/portal/orcamentos/${txt(f, 'id')}/reprovar`, { method: 'POST', body: JSON.stringify({ motivo: txt(f, 'motivo') }) });
  } catch (e) {
    return { erro: mensagemErro(e) };
  }
  revalidatePath('/portal/orcamentos');
  return { ok: 'Orçamento recusado.' };
}
