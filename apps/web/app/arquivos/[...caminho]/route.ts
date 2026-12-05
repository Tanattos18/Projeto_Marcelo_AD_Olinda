import { cookies } from 'next/headers';
import { API_URL, COOKIE_AT } from '@/lib/api';

/** Proxy autenticado de arquivos da API (anexos, PDFs): o navegador não tem o token, o servidor Next tem. */
export async function GET(_: Request, { params }: { params: Promise<{ caminho: string[] }> }) {
  const { caminho } = await params;
  const at = (await cookies()).get(COOKIE_AT)?.value;
  if (!at) return new Response('Não autenticado', { status: 401 });
  const res = await fetch(`${API_URL}/v1/${caminho.map(encodeURIComponent).join('/')}`, {
    headers: { authorization: `Bearer ${at}` },
    cache: 'no-store',
  });
  if (!res.ok) return new Response('Arquivo não encontrado', { status: res.status });
  return new Response(res.body, {
    headers: {
      'content-type': res.headers.get('content-type') ?? 'application/octet-stream',
      'content-disposition': res.headers.get('content-disposition') ?? 'inline',
    },
  });
}
