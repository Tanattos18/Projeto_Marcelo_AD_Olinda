'use server';
import { revalidatePath } from 'next/cache';
import { api, mensagemErro } from '@/lib/api';
import type { Estado } from '@/app/actions';

const txt = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
const numBR = (v: string) => Number(v.includes(',') ? v.replace(/\./g, '').replace(',', '.') : v);

async function enviar(path: string, body: object | undefined, ok: string, revalidar: string[]): Promise<Estado> {
  try {
    await api(path, { method: 'POST', body: body ? JSON.stringify(body) : undefined });
  } catch (e) {
    return { erro: mensagemErro(e) };
  }
  revalidar.forEach((r) => revalidatePath(r));
  return { ok };
}

export async function emitirNfseOsAction(_: Estado, f: FormData): Promise<Estado> {
  const osId = txt(f, 'osId');
  return enviar(`/os/${osId}/nfse`, undefined, 'NFS-e emitida.', [`/os/${osId}`, '/nfse']);
}

export async function emitirAvulsaAction(_: Estado, f: FormData): Promise<Estado> {
  return enviar(
    '/nfse',
    { clienteId: txt(f, 'clienteId'), discriminacao: txt(f, 'discriminacao'), valor: numBR(txt(f, 'valor')), codigoFiscal: txt(f, 'codigoFiscal') },
    'NFS-e emitida.',
    ['/nfse'],
  );
}

export async function cancelarNfseAction(_: Estado, f: FormData): Promise<Estado> {
  return enviar(`/nfse/${txt(f, 'id')}/cancelar`, { motivo: txt(f, 'motivo') }, 'NFS-e cancelada.', ['/nfse', `/os/${txt(f, 'osId')}`]);
}

export async function atualizarNfseAction(_: Estado, f: FormData): Promise<Estado> {
  return enviar(`/nfse/${txt(f, 'id')}/atualizar`, undefined, 'Situação atualizada.', ['/nfse', `/os/${txt(f, 'osId')}`]);
}
