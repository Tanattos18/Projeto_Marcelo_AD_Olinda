'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { api, mensagemErro } from '@/lib/api';
import type { Estado } from '@/app/actions';

const txt = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
const numBR = (v: string) => Number(v.includes(',') ? v.replace(/\./g, '').replace(',', '.') : v) || 0;

const dados = (f: FormData) => ({
  itens: JSON.parse(txt(f, 'itens') || '[]'),
  desconto: numBR(txt(f, 'desconto')),
  validade: txt(f, 'validade'),
  observacoes: txt(f, 'observacoes'),
});

export async function criarOrcamentoAction(_: Estado, f: FormData): Promise<Estado> {
  let id: string;
  try {
    id = (await api<{ id: string }>('/orcamentos', { method: 'POST', body: JSON.stringify({ chamadoId: txt(f, 'chamadoId'), ...dados(f) }) })).id;
  } catch (e) {
    return { erro: mensagemErro(e) };
  }
  redirect(`/orcamentos/${id}`);
}

async function acao(id: string, fn: () => Promise<unknown>, ok: string): Promise<Estado> {
  try {
    await fn();
  } catch (e) {
    return { erro: mensagemErro(e) };
  }
  revalidatePath(`/orcamentos/${id}`);
  return { ok };
}

export async function salvarOrcamentoAction(_: Estado, f: FormData): Promise<Estado> {
  const id = txt(f, 'id');
  return acao(id, () => api(`/orcamentos/${id}`, { method: 'PATCH', body: JSON.stringify(dados(f)) }), 'Orçamento salvo.');
}

export async function enviarOrcamentoAction(_: Estado, f: FormData): Promise<Estado> {
  const id = txt(f, 'id');
  return acao(id, () => api(`/orcamentos/${id}/enviar`, { method: 'POST' }), 'Marcado como enviado.');
}

export async function aprovarOrcamentoAction(_: Estado, f: FormData): Promise<Estado> {
  const id = txt(f, 'id');
  return acao(id, () => api(`/orcamentos/${id}/aprovar`, { method: 'POST' }), 'Orçamento aprovado.');
}

export async function reprovarOrcamentoAction(_: Estado, f: FormData): Promise<Estado> {
  const id = txt(f, 'id');
  return acao(
    id,
    () => api(`/orcamentos/${id}/reprovar`, { method: 'POST', body: JSON.stringify({ motivo: txt(f, 'motivo') }) }),
    'Orçamento reprovado; chamado encerrado.',
  );
}
