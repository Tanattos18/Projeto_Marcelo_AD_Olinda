'use server';
import { revalidatePath } from 'next/cache';
import { api, mensagemErro } from '@/lib/api';
import type { Estado } from '@/app/actions';

const txt = (f: FormData, k: string) => String(f.get(k) ?? '').trim();

async function enviar(path: string, body: object, ok: string, revalidar: string[]): Promise<Estado> {
  try {
    await api(path, { method: 'POST', body: JSON.stringify(body) });
  } catch (e) {
    return { erro: mensagemErro(e) };
  }
  revalidar.forEach((r) => revalidatePath(r));
  return { ok };
}

export async function faturarAction(_: Estado, f: FormData): Promise<Estado> {
  const osId = txt(f, 'osId');
  return enviar(
    `/os/${osId}/faturar`,
    { parcelas: Number(txt(f, 'parcelas')), primeiroVencimento: txt(f, 'primeiroVencimento'), intervaloDias: Number(txt(f, 'intervaloDias')) || 30 },
    'Faturado.',
    [`/os/${osId}`, '/financeiro'],
  );
}

export async function baixarAction(_: Estado, f: FormData): Promise<Estado> {
  return enviar(
    `/contas-receber/${txt(f, 'id')}/baixar`,
    { pagoEm: txt(f, 'pagoEm'), formaPagamento: txt(f, 'formaPagamento') },
    'Baixa registrada.',
    ['/financeiro', `/os/${txt(f, 'osId')}`],
  );
}

export async function estornarAction(_: Estado, f: FormData): Promise<Estado> {
  return enviar(`/contas-receber/${txt(f, 'id')}/estornar`, { motivo: txt(f, 'motivo') }, 'Baixa estornada.', ['/financeiro']);
}

export async function pagarComissoesAction(_: Estado, f: FormData): Promise<Estado> {
  const ids = f.getAll('ids').map(String);
  if (!ids.length) return { erro: 'Selecione ao menos uma comissão.' };
  return enviar('/comissoes/pagar', { ids }, 'Comissões marcadas como pagas.', ['/financeiro']);
}
