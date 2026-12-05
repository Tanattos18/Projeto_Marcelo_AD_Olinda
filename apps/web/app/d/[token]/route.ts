import { API_URL } from '@/lib/api';

/** Link público do PDF enviado ao cliente (WhatsApp/e-mail): sem login, token temporário validado na API. */
export async function GET(_: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const res = await fetch(`${API_URL}/v1/publico/documentos/${encodeURIComponent(token)}`, { cache: 'no-store' });
  if (!res.ok) {
    const msg = res.status === 410 ? 'Este link expirou. Peça um novo à empresa.' : 'Documento não encontrado.';
    return new Response(`<!doctype html><meta charset="utf-8"><title>Documento</title><p style="font-family:sans-serif;padding:2rem">${msg}</p>`, {
      status: res.status,
      headers: { 'content-type': 'text/html; charset=utf-8' },
    });
  }
  return new Response(res.body, {
    headers: { 'content-type': 'application/pdf', 'content-disposition': res.headers.get('content-disposition') ?? 'inline' },
  });
}
