import * as SQLite from 'expo-sqlite';

/** Banco local do app (seção 5.9). Tudo que o técnico faz vai primeiro para cá. */
let banco: Promise<SQLite.SQLiteDatabase> | null = null;

export function db() {
  banco ??= (async () => {
    const d = await SQLite.openDatabaseAsync('tecnico.db');
    await d.execAsync(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS os (id TEXT PRIMARY KEY, dados TEXT NOT NULL, baixadaEm TEXT NOT NULL);
      -- Fila de mutações, enviada em ordem (seq). erro_final = recusada pelo servidor (não tenta de novo).
      CREATE TABLE IF NOT EXISTS fila (
        seq INTEGER PRIMARY KEY AUTOINCREMENT,
        id TEXT NOT NULL UNIQUE,
        tipo TEXT NOT NULL,
        osId TEXT NOT NULL,
        dados TEXT,
        criadoEm TEXT NOT NULL,
        tentativas INTEGER NOT NULL DEFAULT 0,
        proximaEm INTEGER NOT NULL DEFAULT 0,
        erro TEXT,
        erroFinal INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS fotos (
        id TEXT PRIMARY KEY, osId TEXT NOT NULL, tipo TEXT NOT NULL, uri TEXT NOT NULL,
        enviada INTEGER NOT NULL DEFAULT 0, tentativas INTEGER NOT NULL DEFAULT 0, proximaEm INTEGER NOT NULL DEFAULT 0, erro TEXT
      );
      CREATE TABLE IF NOT EXISTS assinaturas (
        osId TEXT PRIMARY KEY, uri TEXT NOT NULL, nome TEXT NOT NULL,
        enviada INTEGER NOT NULL DEFAULT 0, tentativas INTEGER NOT NULL DEFAULT 0, proximaEm INTEGER NOT NULL DEFAULT 0, erro TEXT
      );
    `);
    return d;
  })();
  return banco;
}

export type Resposta = { pergunta: string; resposta: 'ok' | 'nao_ok' | 'na' | null; obs?: string };

export type OsLocal = {
  id: string;
  numero: string;
  status: 'aberta' | 'agendada' | 'em_execucao' | 'finalizada' | 'cancelada';
  agendadoPara: string | null;
  agendadoAte: string | null;
  diagnostico: string | null;
  solucao: string | null;
  assinaturaNome: string | null;
  chamado: {
    numero: string;
    descricao: string;
    cliente: { nome: string; telefone: string | null };
    local: { apelido: string; enderecoJson: { logradouro: string; numero: string; bairro: string; cidade: string }; contato: string | null; acesso: string | null } | null;
    equipamento: { tipo: string; marca: string | null; modelo: string | null; capacidade: string | null; serie: string | null } | null;
  };
  itensServico: { descricao: string; qtd: string }[];
  itensPeca: { descricao: string; qtd: string }[];
  checklist: Resposta[];
};

export async function listarOs(): Promise<OsLocal[]> {
  const linhas = await (await db()).getAllAsync<{ dados: string }>('SELECT dados FROM os');
  return linhas.map((l) => JSON.parse(l.dados) as OsLocal).sort((a, b) => (a.agendadoPara ?? '').localeCompare(b.agendadoPara ?? ''));
}

export async function obterOs(id: string): Promise<OsLocal | null> {
  const l = await (await db()).getFirstAsync<{ dados: string }>('SELECT dados FROM os WHERE id = ?', id);
  return l ? (JSON.parse(l.dados) as OsLocal) : null;
}

export async function salvarOs(os: OsLocal) {
  await (await db()).runAsync('INSERT OR REPLACE INTO os (id, dados, baixadaEm) VALUES (?, ?, ?)', os.id, JSON.stringify(os), new Date().toISOString());
}

/** Total de itens ainda não sincronizados (indicador permanente). */
export async function pendencias() {
  const d = await db();
  const r = await d.getFirstAsync<{ n: number }>(
    `SELECT (SELECT COUNT(*) FROM fila WHERE erroFinal = 0)
          + (SELECT COUNT(*) FROM fotos WHERE enviada = 0)
          + (SELECT COUNT(*) FROM assinaturas WHERE enviada = 0) AS n`,
  );
  return r?.n ?? 0;
}

export async function errosFinais() {
  return (await db()).getAllAsync<{ seq: number; tipo: string; osId: string; erro: string }>(
    'SELECT seq, tipo, osId, erro FROM fila WHERE erroFinal = 1 ORDER BY seq DESC LIMIT 20',
  );
}
