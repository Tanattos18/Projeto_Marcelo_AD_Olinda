import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { API_URL, guardarTokens, limparTokens } from './api';

/** Login offline: credencial em cache vale por N dias desde o último login online (seção 5.9). */
export const DIAS_LOGIN_OFFLINE = 7;
const CHAVE = 'sessao';

export type Sessao = { nome: string; email: string; ultimoOnline: number };
type Cache = Sessao & { hash: string; sal: string };

const hashSenha = (email: string, senha: string, sal: string) =>
  Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${sal}:${email.toLowerCase()}:${senha}`);

export async function sessaoAtual(): Promise<Sessao | null> {
  const c = await SecureStore.getItemAsync(CHAVE);
  if (!c) return null;
  const s = JSON.parse(c) as Cache;
  return Date.now() - s.ultimoOnline < DIAS_LOGIN_OFFLINE * 86_400_000 ? { nome: s.nome, email: s.email, ultimoOnline: s.ultimoOnline } : null;
}

/**
 * Tenta o login online; sem rede, confere a credencial em cache (hash com sal, nunca a senha).
 * Só perfil técnico entra no app.
 */
export async function entrar(email: string, senha: string): Promise<Sessao> {
  try {
    const r = await fetch(`${API_URL}/v1/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, senha }),
    });
    const corpo = await r.json();
    if (!r.ok) throw new Error(corpo.message ?? 'E-mail ou senha inválidos.');
    if (corpo.usuario.perfil !== 'tecnico') throw new Error('Este app é só para técnicos.');
    await guardarTokens(corpo.accessToken, corpo.refreshToken);
    const sal = Crypto.randomUUID();
    const cache: Cache = { nome: corpo.usuario.nome, email: email.toLowerCase(), ultimoOnline: Date.now(), sal, hash: await hashSenha(email, senha, sal) };
    await SecureStore.setItemAsync(CHAVE, JSON.stringify(cache));
    return cache;
  } catch (e) {
    if (!(e instanceof TypeError)) throw e; // TypeError = sem rede; o resto é resposta do servidor
    const c = await SecureStore.getItemAsync(CHAVE);
    const s = c ? (JSON.parse(c) as Cache) : null;
    const valida = s && s.email === email.toLowerCase() && Date.now() - s.ultimoOnline < DIAS_LOGIN_OFFLINE * 86_400_000;
    if (valida && (await hashSenha(email, senha, s.sal)) === s.hash) return s;
    throw new Error(`Sem internet. Login offline só funciona para quem entrou online nos últimos ${DIAS_LOGIN_OFFLINE} dias.`);
  }
}

export async function sair() {
  await limparTokens();
  await SecureStore.deleteItemAsync(CHAVE);
}
