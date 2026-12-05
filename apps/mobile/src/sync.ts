import * as Crypto from 'expo-crypto';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { api, ErroApi } from './api';
import { db, obterOs, OsLocal, Resposta, salvarOs } from './db';

type TipoMutacao = 'iniciar' | 'checklist' | 'laudo' | 'finalizar';

/** Backoff exponencial: 5 s, 10 s, 20 s… até 10 min. */
export const proximaTentativa = (tentativas: number, agora = Date.now()) => agora + Math.min(5_000 * 2 ** tentativas, 600_000);

/**
 * Toda ação do técnico: aplica na cópia local (aparece na hora, mesmo offline) e entra na fila.
 * RN-REF-015: estes campos (checklist, laudo) são do app — no próximo download continuam valendo os locais até sincronizar.
 */
export async function registrar(osId: string, tipo: TipoMutacao, dados?: Record<string, unknown>) {
  const os = await obterOs(osId);
  if (os) {
    if (tipo === 'iniciar') os.status = 'em_execucao';
    if (tipo === 'checklist') os.checklist = dados!.respostas as Resposta[];
    if (tipo === 'laudo') Object.assign(os, dados);
    if (tipo === 'finalizar') os.status = 'finalizada';
    await salvarOs(os);
  }
  await (await db()).runAsync(
    'INSERT INTO fila (id, tipo, osId, dados, criadoEm) VALUES (?, ?, ?, ?, ?)',
    Crypto.randomUUID(),
    tipo,
    osId,
    dados ? JSON.stringify(dados) : null,
    new Date().toISOString(),
  );
}

/** Foto da câmera: comprime (lado maior 1600 px, JPEG 70%) e guarda para enviar depois (RF-REF-035). */
export async function adicionarFoto(osId: string, tipo: 'antes' | 'depois' | 'laudo' | 'assinatura', uri: string) {
  const imagem = await ImageManipulator.manipulate(uri).resize({ width: 1600 }).renderAsync();
  const salva = await imagem.saveAsync({ compress: 0.7, format: SaveFormat.JPEG });
  await (await db()).runAsync('INSERT INTO fotos (id, osId, tipo, uri) VALUES (?, ?, ?, ?)', Crypto.randomUUID(), osId, tipo, salva.uri);
}

/** Assinatura salva local até sincronizar (RF-REF-036). Uma por OS; assinar de novo substitui. */
export async function salvarAssinatura(osId: string, uri: string, nome: string) {
  await (await db()).runAsync('INSERT OR REPLACE INTO assinaturas (osId, uri, nome) VALUES (?, ?, ?)', osId, uri, nome);
  const os = await obterOs(osId);
  if (os) await salvarOs({ ...os, assinaturaNome: nome });
}

let rodando = false;

/**
 * Sincronização (RF-REF-037): 1) fotos e assinaturas, 2) fila em ordem, 3) download das OS.
 * Falha de rede → tenta depois com backoff. Recusa do servidor (4xx / conflito) → erro final, visível ao técnico.
 */
export async function sincronizar(): Promise<{ ok: boolean; mensagem?: string }> {
  if (rodando) return { ok: true };
  rodando = true;
  try {
    const d = await db();
    const agora = Date.now();

    for (const f of await d.getAllAsync<{ id: string; osId: string; tipo: string; uri: string; tentativas: number }>(
      'SELECT * FROM fotos WHERE enviada = 0 AND proximaEm <= ?',
      agora,
    )) {
      const fd = new FormData();
      fd.append('tipo', f.tipo);
      fd.append('criadoOffline', 'true');
      fd.append('idCliente', f.id);
      fd.append('fotos', { uri: f.uri, name: `${f.id}.jpg`, type: 'image/jpeg' } as unknown as Blob);
      try {
        await api(`/os/${f.osId}/fotos`, { method: 'POST', body: fd });
        await d.runAsync('UPDATE fotos SET enviada = 1, erro = NULL WHERE id = ?', f.id);
      } catch (e) {
        await falhou(d, 'fotos', 'id', f.id, f.tentativas, e);
      }
    }

    for (const a of await d.getAllAsync<{ osId: string; uri: string; nome: string; tentativas: number }>(
      'SELECT * FROM assinaturas WHERE enviada = 0 AND proximaEm <= ?',
      agora,
    )) {
      const fd = new FormData();
      fd.append('nome', a.nome);
      fd.append('assinatura', { uri: a.uri, name: 'assinatura.png', type: 'image/png' } as unknown as Blob);
      try {
        await api(`/os/${a.osId}/assinatura`, { method: 'POST', body: fd });
        await d.runAsync('UPDATE assinaturas SET enviada = 1, erro = NULL WHERE osId = ?', a.osId);
      } catch (e) {
        await falhou(d, 'assinaturas', 'osId', a.osId, a.tentativas, e);
      }
    }

    // Mutações vão em lote e em ordem; a API devolve um resultado por id (idempotente).
    // "finalizar" só sai depois que fotos e assinatura da OS subiram (senão o servidor recusaria por falta de assinatura).
    const uploadsPendentes = new Set(
      (
        await d.getAllAsync<{ osId: string }>('SELECT osId FROM fotos WHERE enviada = 0 UNION SELECT osId FROM assinaturas WHERE enviada = 0')
      ).map((x) => x.osId),
    );
    const fila = (
      await d.getAllAsync<{ seq: number; id: string; tipo: string; osId: string; dados: string | null; criadoEm: string; tentativas: number }>(
        'SELECT * FROM fila WHERE erroFinal = 0 AND proximaEm <= ? ORDER BY seq',
        agora,
      )
    ).filter((m) => !(m.tipo === 'finalizar' && uploadsPendentes.has(m.osId)));
    if (fila.length) {
      try {
        const r = await api<{ resultados: { id: string; ok: boolean; erro?: string }[] }>('/app/mutacoes', {
          method: 'POST',
          body: JSON.stringify({ mutacoes: fila.map((m) => ({ id: m.id, tipo: m.tipo, osId: m.osId, dados: m.dados ? JSON.parse(m.dados) : undefined, criadoEm: m.criadoEm })) }),
        });
        for (const res of r.resultados) {
          if (res.ok) await d.runAsync('DELETE FROM fila WHERE id = ?', res.id);
          else await d.runAsync('UPDATE fila SET erroFinal = 1, erro = ? WHERE id = ?', res.erro ?? 'Recusado pelo servidor', res.id);
        }
      } catch (e) {
        const t = Math.max(...fila.map((m) => m.tentativas));
        await d.runAsync('UPDATE fila SET tentativas = tentativas + 1, proximaEm = ?, erro = ? WHERE erroFinal = 0', proximaTentativa(t), String(e));
      }
    }

    await baixar();
    return { ok: true };
  } catch (e) {
    return { ok: false, mensagem: e instanceof Error ? e.message : String(e) };
  } finally {
    rodando = false;
  }
}

async function falhou(d: Awaited<ReturnType<typeof db>>, tabela: 'fotos' | 'assinaturas', chave: string, valor: string, tentativas: number, e: unknown) {
  // 4xx = o servidor recusou (ex.: OS finalizada); não adianta repetir.
  const final = e instanceof ErroApi && e.status < 500 && e.status !== 401;
  await d.runAsync(
    `UPDATE ${tabela} SET tentativas = tentativas + 1, proximaEm = ?, erro = ? WHERE ${chave} = ?`,
    final ? Number.MAX_SAFE_INTEGER : proximaTentativa(tentativas),
    String(e instanceof Error ? e.message : e),
    valor,
  );
}

/** Baixa as OS do técnico. RN-REF-015: checklist/laudo locais pendentes vencem; status/agenda vêm do servidor. */
async function baixar() {
  const r = await api<{ ordens: OsLocal[] }>('/app/os');
  const d = await db();
  const pendentes = await d.getAllAsync<{ osId: string; tipo: string }>('SELECT DISTINCT osId, tipo FROM fila WHERE erroFinal = 0');
  for (const remota of r.ordens) {
    const local = await obterOs(remota.id);
    const minhas = new Set(pendentes.filter((p) => p.osId === remota.id).map((p) => p.tipo));
    await salvarOs({
      ...remota,
      ...(local && minhas.has('checklist') && { checklist: local.checklist }),
      ...(local && minhas.has('laudo') && { diagnostico: local.diagnostico, solucao: local.solucao }),
      // Status macro é do servidor, exceto quando ainda há início/finalização local para enviar.
      ...(local && (minhas.has('iniciar') || minhas.has('finalizar')) && { status: local.status }),
    });
  }
  // OS que saíram do técnico (reatribuídas) somem da lista se não houver pendência local.
  const ids = new Set(r.ordens.map((o) => o.id));
  const comPendencia = new Set(pendentes.map((p) => p.osId));
  for (const o of await d.getAllAsync<{ id: string }>('SELECT id FROM os')) {
    if (!ids.has(o.id) && !comPendencia.has(o.id)) await d.runAsync('DELETE FROM os WHERE id = ?', o.id);
  }
}
