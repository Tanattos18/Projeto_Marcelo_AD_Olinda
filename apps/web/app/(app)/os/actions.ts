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

export async function checklistOsAction(_: Estado, f: FormData): Promise<Estado> {
  const id = txt(f, 'id');
  return acao(id, () => api(`/os/${id}/checklist`, { method: 'PUT', body: JSON.stringify({ respostas: JSON.parse(txt(f, 'respostas') || '[]') }) }), 'Checklist salvo.');
}

export async function laudoOsAction(_: Estado, f: FormData): Promise<Estado> {
  const id = txt(f, 'id');
  return acao(
    id,
    () => api(`/os/${id}/laudo`, { method: 'PATCH', body: JSON.stringify({ diagnostico: txt(f, 'diagnostico'), solucao: txt(f, 'solucao') }) }),
    'Laudo salvo.',
  );
}

export async function fotosOsAction(_: Estado, f: FormData): Promise<Estado> {
  const id = txt(f, 'id');
  const fd = new FormData();
  fd.set('tipo', txt(f, 'tipo'));
  f.getAll('fotos').forEach((a) => a instanceof File && a.size > 0 && fd.append('fotos', a));
  if (!fd.has('fotos')) return { erro: 'Escolha ao menos uma foto.' };
  return acao(id, () => api(`/os/${id}/fotos`, { method: 'POST', body: fd }), 'Fotos enviadas.');
}

export async function assinaturaOsAction(_: Estado, f: FormData): Promise<Estado> {
  const id = txt(f, 'id');
  const fd = new FormData();
  fd.set('nome', txt(f, 'nome'));
  fd.set('assinatura', f.get('assinatura') as File);
  return acao(id, () => api(`/os/${id}/assinatura`, { method: 'POST', body: fd }), 'Assinatura salva.');
}

export async function finalizarOsAction(_: Estado, f: FormData): Promise<Estado> {
  const id = txt(f, 'id');
  return acao(id, () => api(`/os/${id}/finalizar`, { method: 'POST' }), 'OS finalizada.');
}

export async function reabrirOsAction(_: Estado, f: FormData): Promise<Estado> {
  const id = txt(f, 'id');
  return acao(id, () => api(`/os/${id}/reabrir`, { method: 'POST', body: JSON.stringify({ motivo: txt(f, 'motivo') }) }), 'OS reaberta.');
}

export async function autorizarEstoqueAction(_: Estado, f: FormData): Promise<Estado> {
  const id = txt(f, 'id');
  return acao(id, () => api(`/os/${id}/autorizar-estoque`, { method: 'POST' }), 'Baixa autorizada.');
}
