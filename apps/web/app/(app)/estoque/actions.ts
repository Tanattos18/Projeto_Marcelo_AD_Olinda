'use server';
import { revalidatePath } from 'next/cache';
import { api, mensagemErro } from '@/lib/api';
import type { Estado } from '@/app/actions';

const txt = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
const numBR = (v: string) => Number(v.includes(',') ? v.replace(/\./g, '').replace(',', '.') : v);

async function enviar(path: string, body: object, ok: string): Promise<Estado> {
  try {
    await api(path, { method: 'POST', body: JSON.stringify(body) });
  } catch (e) {
    return { erro: mensagemErro(e) };
  }
  revalidatePath('/estoque');
  revalidatePath('/pecas');
  return { ok };
}

export async function entradaAction(_: Estado, f: FormData): Promise<Estado> {
  return enviar('/estoque/entradas', { pecaId: txt(f, 'pecaId'), qtd: numBR(txt(f, 'qtd')), motivo: txt(f, 'motivo') }, 'Entrada registrada.');
}

export async function ajusteAction(_: Estado, f: FormData): Promise<Estado> {
  return enviar(
    '/estoque/ajustes',
    { pecaId: txt(f, 'pecaId'), saldoContado: numBR(txt(f, 'saldoContado')), motivo: txt(f, 'motivo') },
    'Ajuste registrado.',
  );
}
