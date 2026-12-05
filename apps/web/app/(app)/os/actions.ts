'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { api, mensagemErro } from '@/lib/api';
import { localParaIso } from '@/lib/formato';
import type { Estado } from '@/app/actions';

const txt = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
const numBR = (v: string) => Number(v.includes(',') ? v.replace(/\./g, '').replace(',', '.') : v) || 0;

async function acao(id: string, fn: () => Promise<unknown>, ok: string): Promise<Estado> {
  try {
    await fn();
  } catch (e) {
    return { erro: mensagemErro(e) };
  }
  revalidatePath(`/os/${id}`);
  revalidatePath('/agenda');
  return { ok };
}

export async function criarOsDiretaAction(_: Estado, f: FormData): Promise<Estado> {
  let id: string;
  try {
    id = (await api<{ id: string }>('/os', { method: 'POST', body: JSON.stringify({ chamadoId: txt(f, 'chamadoId'), itens: [] }) })).id;
  } catch (e) {
    return { erro: mensagemErro(e) };
  }
  redirect(`/os/${id}`);
}

export async function agendarOsAction(_: Estado, f: FormData): Promise<Estado> {
  const id = txt(f, 'id');
  return acao(
    id,
    () =>
      api(`/os/${id}/agendar`, {
        method: 'PATCH',
        body: JSON.stringify({
          tecnicoId: txt(f, 'tecnicoId'),
          agendadoPara: localParaIso(txt(f, 'agendadoPara')),
          duracaoMin: Number(txt(f, 'duracaoMin')) || undefined,
        }),
      }),
    'OS agendada.',
  );
}

export async function itensOsAction(_: Estado, f: FormData): Promise<Estado> {
  const id = txt(f, 'id');
  return acao(
    id,
    () =>
      api(`/os/${id}/itens`, {
        method: 'PATCH',
        body: JSON.stringify({ itens: JSON.parse(txt(f, 'itens') || '[]'), desconto: numBR(txt(f, 'desconto')) }),
      }),
    'Itens salvos.',
  );
}

export async function iniciarOsAction(_: Estado, f: FormData): Promise<Estado> {
  const id = txt(f, 'id');
  return acao(id, () => api(`/os/${id}/iniciar`, { method: 'POST' }), 'Execução iniciada.');
}

export async function cancelarOsAction(_: Estado, f: FormData): Promise<Estado> {
  const id = txt(f, 'id');
  return acao(id, () => api(`/os/${id}/cancelar`, { method: 'POST', body: JSON.stringify({ motivo: txt(f, 'motivo') }) }), 'OS cancelada.');
}
