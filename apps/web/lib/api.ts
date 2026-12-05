import 'server-only';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import type { ApiError, LoginResposta } from '@refrigeracao/shared';

export const API_URL = process.env.API_URL ?? 'http://localhost:3333';
export const COOKIE_AT = 'at';
export const COOKIE_RT = 'rt';

export class ApiErro extends Error {
  constructor(
    public status: number,
    public body: ApiError,
  ) {
    super(body.message);
  }
}

/** Chamada server-side à API com o access token do cookie httpOnly. */
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const at = (await cookies()).get(COOKIE_AT)?.value;
  const ip = (await headers()).get('x-forwarded-for');
  const res = await fetch(`${API_URL}/v1${path}`, {
    ...init,
    cache: 'no-store',
    headers: {
      // FormData (upload): o fetch define o multipart com boundary sozinho.
      ...(!(init.body instanceof FormData) && { 'content-type': 'application/json' }),
      ...(at ? { authorization: `Bearer ${at}` } : {}),
      ...(ip ? { 'x-forwarded-for': ip } : {}),
      ...init.headers,
    },
  });
  if (res.status === 401 && at) redirect('/login');
  if (!res.ok) {
    const body = await res.json().catch(() => ({ code: 'ERROR', message: res.statusText }));
    throw new ApiErro(res.status, body);
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}

const ROTULOS: Record<string, string> = {
  nome: 'Nome', email: 'E-mail', senha: 'Senha', novaSenha: 'Nova senha', perfil: 'Perfil', cpfCnpj: 'CPF/CNPJ',
  cnpj: 'CNPJ', razaoSocial: 'Razão social', nomeFantasia: 'Nome fantasia', telefone: 'Telefone',
  cep: 'CEP', logradouro: 'Logradouro', numero: 'Número', bairro: 'Bairro', cidade: 'Cidade', uf: 'UF',
  apelido: 'Apelido', tipo: 'Tipo', garantiaFim: 'Garantia', codigo: 'Código', descricao: 'Descrição',
  unidade: 'Unidade', preco: 'Preço', custo: 'Custo', estoqueMin: 'Estoque mínimo', custoHora: 'Custo/hora',
  comissaoPct: 'Comissão', especialidades: 'Especialidades', usuarioId: 'Usuário',
};
/** "enderecoJson.cep" → "CEP". */
const rotulo = (campo: string) => {
  const ultimo = campo.split('.').pop()!;
  return ROTULOS[ultimo] ?? ultimo;
};

/** Mensagem amigável a partir de um erro da API (inclui erros de validação por campo). */
export function mensagemErro(e: unknown): string {
  if (!(e instanceof ApiErro)) throw e;
  if (e.body.code === 'TOO_MANY_REQUESTS') return 'Muitas tentativas. Aguarde um minuto.';
  const detalhes = Array.isArray(e.body.details)
    ? (e.body.details as { campo: string; erros: string[] }[])
        .map((d) => `${rotulo(d.campo)}: ${d.erros.join(', ')}`)
        .join('; ')
    : '';
  return detalhes ? `${e.body.message} ${detalhes}` : e.body.message;
}

const seguro = process.env.NODE_ENV === 'production';

/** Grava a sessão em cookies httpOnly (o JS do navegador nunca vê os tokens). */
export function gravarSessao(
  jar: { set: (nome: string, valor: string, o: object) => unknown },
  s: Pick<LoginResposta, 'accessToken' | 'refreshToken'>,
) {
  const base = { httpOnly: true, sameSite: 'lax', secure: seguro, path: '/' };
  // 14 min: expira antes do JWT (15 min), então cookie presente = token válido.
  jar.set(COOKIE_AT, s.accessToken, { ...base, maxAge: 14 * 60 });
  jar.set(COOKIE_RT, s.refreshToken, { ...base, maxAge: 7 * 86_400 });
}
