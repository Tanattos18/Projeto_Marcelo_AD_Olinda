import * as SecureStore from 'expo-secure-store';

/** Endereço da API. No celular use o IP da máquina na rede (ex.: http://192.168.0.10:3333), nunca localhost. */
export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://192.168.0.10:3333';

const CHAVE_AT = 'at';
const CHAVE_RT = 'rt';

export class ErroApi extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

export async function guardarTokens(at: string, rt: string) {
  await SecureStore.setItemAsync(CHAVE_AT, at);
  await SecureStore.setItemAsync(CHAVE_RT, rt);
}

export async function limparTokens() {
  await SecureStore.deleteItemAsync(CHAVE_AT);
  await SecureStore.deleteItemAsync(CHAVE_RT);
}

async function renovar(): Promise<boolean> {
  const rt = await SecureStore.getItemAsync(CHAVE_RT);
  if (!rt) return false;
  const r = await fetch(`${API_URL}/v1/auth/refresh`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ refreshToken: rt }),
  });
  if (!r.ok) return false;
  const s = await r.json();
  await guardarTokens(s.accessToken, s.refreshToken);
  return true;
}

/** Chamada autenticada; renova o access token uma vez se expirou. Erro de rede propaga (o chamador decide tentar depois). */
export async function api<T>(caminho: string, init: RequestInit = {}, tentouRenovar = false): Promise<T> {
  const at = await SecureStore.getItemAsync(CHAVE_AT);
  const r = await fetch(`${API_URL}/v1${caminho}`, {
    ...init,
    headers: {
      ...(!(init.body instanceof FormData) && { 'content-type': 'application/json' }),
      ...(at && { authorization: `Bearer ${at}` }),
      ...init.headers,
    },
  });
  if (r.status === 401 && !tentouRenovar && (await renovar())) return api(caminho, init, true);
  if (!r.ok) {
    const corpo = await r.json().catch(() => ({}));
    throw new ErroApi(r.status, corpo.code ?? 'ERRO', corpo.message ?? `Erro ${r.status}`);
  }
  return (r.status === 204 ? undefined : await r.json()) as T;
}
