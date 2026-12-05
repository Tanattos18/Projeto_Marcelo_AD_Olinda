'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { api, mensagemErro } from '@/lib/api';
import type { Estado } from '@/app/actions';

const txt = (f: FormData, k: string) => String(f.get(k) ?? '').trim();

/** Arquivos válidos de um input file (o navegador manda um File vazio quando nada é escolhido). */
export const arquivosDe = async (f: FormData, campo = 'arquivos') => {
  const fd = new FormData();
  f.getAll(campo).forEach((a) => a instanceof File && a.size > 0 && fd.append(campo, a));
  return fd;
};

async function executar(fn: () => Promise<unknown>, revalidar: string, ok = 'Salvo.'): Promise<Estado> {
  try {
    await fn();
  } catch (e) {
    return { erro: mensagemErro(e) };
  }
  revalidatePath(revalidar);
  return { ok };
}

export async function criarChamadoAction(_: Estado, f: FormData): Promise<Estado> {
  let id: string;
  try {
    const c = await api<{ id: string }>('/chamados', {
      method: 'POST',
      body: JSON.stringify({
        clienteId: txt(f, 'clienteId'),
        localId: txt(f, 'localId'),
        equipamentoId: txt(f, 'equipamentoId'),
        descricao: txt(f, 'descricao'),
        prioridade: txt(f, 'prioridade'),
        origem: txt(f, 'origem'),
      }),
    });
    id = c.id;
    const fd = await arquivosDe(f);
    if (fd.has('arquivos')) await api(`/chamados/${id}/anexos`, { method: 'POST', body: fd });
  } catch (e) {
    return { erro: mensagemErro(e) };
  }
  redirect(`/chamados/${id}`);
}

export async function triagemAction(_: Estado, f: FormData): Promise<Estado> {
  const id = txt(f, 'id');
  return executar(
    () =>
      api(`/chamados/${id}/triagem`, {
        method: 'PATCH',
        body: JSON.stringify({ status: txt(f, 'status'), prioridade: txt(f, 'prioridade'), observacao: txt(f, 'observacao') }),
      }),
    `/chamados/${id}`,
  );
}

export async function cancelarChamadoAction(_: Estado, f: FormData): Promise<Estado> {
  const id = txt(f, 'id');
  return executar(
    () => api(`/chamados/${id}/cancelar`, { method: 'POST', body: JSON.stringify({ motivo: txt(f, 'motivo') }) }),
    `/chamados/${id}`,
    'Chamado cancelado.',
  );
}

export async function anexarAction(_: Estado, f: FormData): Promise<Estado> {
  const id = txt(f, 'id');
  const fd = await arquivosDe(f);
  if (!fd.has('arquivos')) return { erro: 'Escolha ao menos um arquivo.' };
  return executar(() => api(`/chamados/${id}/anexos`, { method: 'POST', body: fd }), `/chamados/${id}`, 'Anexado.');
}

export async function comentarChamadoAction(_: Estado, f: FormData): Promise<Estado> {
  const id = txt(f, 'id');
  return executar(
    () =>
      api(`/chamados/${id}/comentarios`, {
        method: 'POST',
        body: JSON.stringify({ corpo: txt(f, 'corpo'), visivelCliente: f.get('visivelCliente') === 'on' }),
      }),
    `/chamados/${id}`,
    'Comentário enviado.',
  );
}
