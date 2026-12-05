// Cria os arquivos .env a partir dos exemplos na primeira execução (com JWT_SECRET aleatório)
// e localiza um Chrome para gerar PDFs, se ainda não houver PUPPETEER_EXECUTABLE_PATH.
import { appendFileSync, copyFileSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { homedir } from 'node:os';
import { join } from 'node:path';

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

/** Chrome headless baixado pelo Puppeteer (mais novo primeiro) ou Chrome/Edge instalados no Windows. */
function acharChrome() {
  const cache = join(homedir(), '.cache', 'puppeteer', 'chrome-headless-shell');
  const baixados = existsSync(cache)
    ? readdirSync(cache)
        .sort()
        .reverse()
        .map((v) => join(cache, v, 'chrome-headless-shell-win64', 'chrome-headless-shell.exe'))
    : [];
  const instalados = [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  ];
  return [...baixados, ...instalados].find((p) => existsSync(p));
}

if (process.platform === 'win32' && !/^PUPPETEER_EXECUTABLE_PATH=/m.test(readFileSync(api, 'utf8'))) {
  const chrome = acharChrome();
  if (chrome) {
    appendFileSync(api, `\nPUPPETEER_EXECUTABLE_PATH=${chrome.replace(/\\/g, '/')}\n`);
    console.log(`PDF: usando ${chrome}`);
  } else {
    console.log('PDF: nenhum Chrome encontrado; o Puppeteer tentará o próprio download.');
  }
}
