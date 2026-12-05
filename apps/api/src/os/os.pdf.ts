import type { EmpresaConfig } from '@prisma/client';
import { brl, CSS, dataBR, esc } from '../pdf/pdf.service';
import { blocoCliente, cabecalhoEmpresa, tabelaItens } from '../orcamentos/orcamento.pdf';
import type { RespostaChecklist } from './execucao.service';

const RESPOSTA = { ok: 'OK', nao_ok: 'Não OK', na: 'N/A' } as const;
const TIPO_FOTO = { antes: 'Antes', depois: 'Depois', laudo: 'Laudo', assinatura: 'Documento assinado' } as const;

/** PDF da OS (CA-REF-004): dados do cliente, itens, checklist, laudo, fotos e assinatura. Imagens já em data URI. */
export function osHtml(
  os: {
    numero: string;
    status: string;
    desconto: unknown;
    agendadoPara: Date | null;
    iniciadaEm: Date | null;
    finalizadaEm: Date | null;
    diagnostico: string | null;
    solucao: string | null;
    assinaturaNome: string | null;
    chamado: Parameters<typeof blocoCliente>[0] extends infer C ? { numero: string; descricao: string; cliente: C; local: Parameters<typeof blocoCliente>[1]; equipamento: Parameters<typeof blocoCliente>[2] } : never;
    tecnico: { usuario: { nome: string } } | null;
    itens: Parameters<typeof tabelaItens>[0];
  },
  checklist: RespostaChecklist[],
  fotos: { tipo: keyof typeof TIPO_FOTO; dataUri: string }[],
  assinaturaDataUri: string | null,
  emp: EmpresaConfig,
) {
  const subtotal = os.itens.reduce((s, i) => s + Number(i.total), 0);
  const total = subtotal - Number(os.desconto);
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><style>${CSS}</style></head><body>
    ${cabecalhoEmpresa(emp, 'Ordem de Serviço', `<b>${esc(os.numero)}</b><br>Chamado ${esc(os.chamado.numero)}<br>${os.finalizadaEm ? `Finalizada em ${dataBR(os.finalizadaEm, true)}` : `Status: ${esc(os.status)}`}`)}
    ${blocoCliente(os.chamado.cliente, os.chamado.local, os.chamado.equipamento)}
    <h2>Atendimento</h2>
    <div class="grid">
      <div>Técnico: ${esc(os.tecnico?.usuario.nome ?? '—')}</div>
      <div>Agendada: ${dataBR(os.agendadoPara, true)} · Início: ${dataBR(os.iniciadaEm, true)}</div>
    </div>
    <p><b>Solicitação:</b> ${esc(os.chamado.descricao)}</p>
    <h2>Diagnóstico</h2><p>${esc(os.diagnostico ?? '—')}</p>
    <h2>Solução</h2><p>${esc(os.solucao ?? '—')}</p>
    ${os.itens.length ? `<h2>Serviços e peças</h2>${tabelaItens(os.itens)}
      <table style="width: 45%; margin-left: auto; margin-top: 8px">
        ${Number(os.desconto) > 0 ? `<tr><td>Desconto</td><td class="dir">- ${brl(os.desconto)}</td></tr>` : ''}
        <tr class="total"><td>Total</td><td class="dir">${brl(total)}</td></tr>
      </table>` : ''}
    ${checklist.length ? `<h2>Checklist</h2><table><thead><tr><th>Item</th><th>Resultado</th><th>Observação</th></tr></thead><tbody>
      ${checklist.map((c) => `<tr><td>${esc(c.pergunta)}</td><td>${c.resposta ? RESPOSTA[c.resposta] : '—'}</td><td>${esc(c.obs ?? '')}</td></tr>`).join('')}
    </tbody></table>` : ''}
    ${fotos.length ? `<h2>Fotos</h2>${fotos.map((f) => `<figure style="display:inline-block;width:32%;margin:0 1% 8px 0"><img class="foto" style="width:100%" src="${f.dataUri}"><figcaption class="muted">${TIPO_FOTO[f.tipo]}</figcaption></figure>`).join('')}` : ''}
    <h2>Assinatura do cliente</h2>
    ${assinaturaDataUri ? `<img src="${assinaturaDataUri}" style="max-height:90px"><div>${esc(os.assinaturaNome ?? '')}</div>` : '<p class="muted">Sem assinatura em tela (ver foto do documento assinado).</p>'}
  </body></html>`;
}
