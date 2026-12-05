// Cria os arquivos .env a partir dos exemplos na primeira execução (com JWT_SECRET aleatório).
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';

const raiz = new URL('..', import.meta.url);
const api = new URL('apps/api/.env', raiz);
const web = new URL('apps/web/.env.local', raiz);

if (!existsSync(api)) {
  const exemplo = readFileSync(new URL('apps/api/.env.example', raiz), 'utf8');
  writeFileSync(api, exemplo.replace(/^JWT_SECRET=.*$/m, `JWT_SECRET=${randomBytes(32).toString('hex')}`));
  console.log('Criado apps/api/.env');
}
if (!existsSync(web)) {
  copyFileSync(new URL('apps/web/.env.example', raiz), web);
  console.log('Criado apps/web/.env.local');
}
