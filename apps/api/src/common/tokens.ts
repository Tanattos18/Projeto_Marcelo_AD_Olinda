import { createHash, randomBytes } from 'node:crypto';

/** Token opaco (refresh, recuperação, convite): só o hash vai para o banco. */
export function gerarToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString('base64url');
  return { token, hash: hashToken(token) };
}

export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
