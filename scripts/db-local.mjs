// Postgres local SEM Docker, usando um PostgreSQL já instalado na máquina.
// Cria um cluster próprio na porta 5433 (mesmas credenciais do docker-compose) — não mexe no serviço existente.
// Uso: node scripts/db-local.mjs [start|stop]   (PG_BIN e PG_LOCAL_DIR sobrescrevem os padrões)
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

function acharBin() {
  if (process.env.PG_BIN) return process.env.PG_BIN;
  const base = 'C:/Program Files/PostgreSQL';
  if (process.platform !== 'win32' || !existsSync(base)) return ''; // usa o PATH
  const v = readdirSync(base).filter((d) => existsSync(join(base, d, 'bin', 'initdb.exe'))).sort((a, b) => b - a)[0];
  if (!v) throw new Error('PostgreSQL não encontrado. Instale-o ou defina PG_BIN.');
  return join(base, v, 'bin');
}

const bin = acharBin();
const exe = (n) => (bin ? join(bin, n) : n);
// Postgres não aceita caminho de dados com acento (ex.: pasta do usuário "Joás").
const dir = process.env.PG_LOCAL_DIR ?? (process.platform === 'win32' ? 'C:/Users/Public/refrigeracao-pgdata' : '.local/pgdata');
const acao = process.argv[2] ?? 'start';

if (acao === 'stop') {
  spawnSync(exe('pg_ctl'), ['-D', dir, 'stop'], { stdio: 'inherit' });
  process.exit(0);
}

const novo = !existsSync(dir);
if (novo) {
  const pw = join(tmpdir(), 'refrig-pw.txt');
  writeFileSync(pw, 'postgres');
  execFileSync(exe('initdb'), ['-D', dir, '-U', 'postgres', `--pwfile=${pw}`, '-E', 'UTF8', '--locale=C', '-A', 'scram-sha-256'], { stdio: 'inherit' });
  rmSync(pw);
}
// stdio ignorado: o postgres herda os handles e travaria o terminal.
spawnSync(exe('pg_ctl'), ['-D', dir, '-o', '-p 5433', '-l', join(dir, 'log.txt'), '-w', 'start'], { stdio: 'ignore' });
if (novo) {
  for (const db of ['refrigeracao', 'refrigeracao_test'])
    execFileSync(exe('psql'), ['-h', 'localhost', '-p', '5433', '-U', 'postgres', '-c', `create database ${db}`], {
      env: { ...process.env, PGPASSWORD: 'postgres' },
      stdio: 'inherit',
    });
}
console.log(`Postgres em localhost:5433 (postgres/postgres). Dados: ${dir}. Parar: pnpm db:stop`);
