// Backup diário do banco + arquivos (seção 6: diário, retenção mínima de 30 dias).
// Uso: node scripts/backup.mjs        (agende com agendar-backup.bat no Windows ou cron no servidor)
// Variáveis: DATABASE_URL (padrão: apps/api/.env), BACKUP_DIR (padrão ./backups), BACKUP_DIAS (padrão 30), PG_BIN.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const envApi = join(raiz, 'apps', 'api', '.env');
const url = process.env.DATABASE_URL ?? (existsSync(envApi) && readFileSync(envApi, 'utf8').match(/^DATABASE_URL=(.*)$/m)?.[1]?.trim());
if (!url) throw new Error('DATABASE_URL não definida.');

const dir = process.env.BACKUP_DIR ?? join(raiz, 'backups');
const dias = Number(process.env.BACKUP_DIAS ?? 30);
mkdirSync(dir, { recursive: true });

function pgDump() {
  if (process.env.PG_BIN) return join(process.env.PG_BIN, 'pg_dump');
  const base = 'C:/Program Files/PostgreSQL';
  if (process.platform === 'win32' && existsSync(base)) {
    const v = readdirSync(base).filter((d) => existsSync(join(base, d, 'bin', 'pg_dump.exe'))).sort((a, b) => b - a)[0];
    if (v) return join(base, v, 'bin', 'pg_dump.exe');
  }
  return 'pg_dump';
}

const carimbo = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 16);
const arquivo = join(dir, `refrigeracao-${carimbo}.dump`);
// Formato custom (-Fc): compactado e restaurável com pg_restore.
execFileSync(pgDump(), ['--format=custom', '--no-owner', `--file=${arquivo}`, url.replace(/\?.*$/, '')], { stdio: 'inherit' });
console.log(`Banco: ${arquivo}`);

// Arquivos (fotos, PDFs, assinaturas) quando o storage é local. Com S3/MinIO, use o versionamento/replicação do bucket.
const storage = process.env.STORAGE_DIR ?? join(raiz, 'apps', 'api', 'storage');
if (existsSync(storage)) {
  cpSync(storage, join(dir, `arquivos-${carimbo}`), { recursive: true });
  console.log(`Arquivos: ${join(dir, `arquivos-${carimbo}`)}`);
}

// Retenção: apaga o que tiver mais de N dias.
const limite = Date.now() - dias * 86_400_000;
for (const nome of readdirSync(dir)) {
  const caminho = join(dir, nome);
  if (/^(refrigeracao-|arquivos-)/.test(nome) && statSync(caminho).mtimeMs < limite) {
    rmSync(caminho, { recursive: true, force: true });
    console.log(`Removido (mais de ${dias} dias): ${nome}`);
  }
}
