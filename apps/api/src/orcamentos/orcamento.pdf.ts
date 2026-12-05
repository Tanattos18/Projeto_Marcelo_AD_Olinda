import type { Cliente, EmpresaConfig, Equipamento, Local, Orcamento, OrcamentoItem } from '@prisma/client';
import { formatarCpfCnpj } from '@refrigeracao/shared';
import { brl, CSS, dataBR, esc } from '../pdf/pdf.service';

type Endereco = { logradouro: string; numero: string; complemento?: string; bairro: string; cidade: string; uf: string; cep: string };
export const enderecoTexto = (e: unknown) => {
  const x = e as Endereco;
  return x?.logradouro ? `${x.logradouro}, ${x.numero}${x.complemento ? ` - ${x.complemento}` : ''} - ${x.bairro}, ${x.cidade}/${x.uf} - CEP ${x.cep}` : '';
};

export const cabecalhoEmpresa = (emp: EmpresaConfig, titulo: string, subtitulo: string) => `
  <div class="topo">
    <div>
      <h1>${esc(emp.nomeFantasia)}</h1>
      <div class="muted">${esc(emp.razaoSocial)} · CNPJ ${esc(formatarCpfCnpj(emp.cnpj))}</div>
      <div class="muted">${esc(enderecoTexto(emp.enderecoJson))}</div>
      <div class="muted">${esc([emp.telefone, emp.email].filter(Boolean).join(' · '))}</div>
    </div>
    <div class="dir"><h1>${esc(titulo)}</h1><div>${subtitulo}</div></div>
  </div>`;

export const blocoCliente = (c: Cliente, local?: Local | null, eq?: Equipamento | null) => `
  <h2>Cliente</h2>
  <div class="grid">
    <div><b>${esc(c.nome)}</b></div><div>${c.tipo === 'PF' ? 'CPF' : 'CNPJ'}: ${esc(formatarCpfCnpj(c.cpfCnpj))}</div>
    <div>${esc([c.telefone, c.email].filter(Boolean).join(' · '))}</div>
    <div>${esc(enderecoTexto(local?.enderecoJson ?? c.enderecoJson))}</div>
    ${local ? `<div>Local: ${esc(local.apelido)}</div>` : ''}
    ${eq ? `<div>Equipamento: ${esc([eq.tipo, eq.marca, eq.modelo, eq.capacidade].filter(Boolean).join(' · '))}${eq.serie ? ` · série ${esc(eq.serie)}` : ''}</div>` : ''}
  </div>`;

export const tabelaItens = (itens: Pick<OrcamentoItem, 'tipo' | 'descricao' | 'qtd' | 'precoUnit' | 'total'>[]) => `
  <table>
    <thead><tr><th>Item</th><th>Tipo</th><th class="dir">Qtd</th><th class="dir">Unitário</th><th class="dir">Total</th></tr></thead>
    <tbody>
      ${itens
        .map(
          (i) => `<tr><td>${esc(i.descricao)}</td><td>${i.tipo === 'servico' ? 'Serviço' : 'Peça'}</td>
          <td class="dir">${Number(i.qtd).toLocaleString('pt-BR')}</td><td class="dir">${brl(i.precoUnit)}</td><td class="dir">${brl(i.total)}</td></tr>`,
        )
        .join('')}
    </tbody>
  </table>`;

export function orcamentoHtml(
  o: Orcamento & { itens: OrcamentoItem[]; chamado: { numero: string; descricao: string; cliente: Cliente; local: Local | null; equipamento: Equipamento | null } },
  emp: EmpresaConfig,
) {
  const aprovado = o.status === 'aprovado'
    ? `<p><b>Aprovado</b> em ${dataBR(o.aprovadoEm, true)} (${esc(o.aprovadoVia)}${o.aprovadoIp ? `, IP ${esc(o.aprovadoIp)}` : ''}).</p>`
    : '';
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><style>${CSS}</style></head><body>
    ${cabecalhoEmpresa(emp, 'Orçamento', `<b>${esc(o.numero)}</b><br>Emitido em ${dataBR(o.criadoEm, true)}<br>Válido até ${dataBR(o.validade)}`)}
    ${blocoCliente(o.chamado.cliente, o.chamado.local, o.chamado.equipamento)}
    <h2>Solicitação (${esc(o.chamado.numero)})</h2><p>${esc(o.chamado.descricao)}</p>
    <h2>Itens</h2>
    ${tabelaItens(o.itens)}
    <table style="width: 45%; margin-left: auto; margin-top: 8px">
      <tr><td>Subtotal</td><td class="dir">${brl(o.subtotal)}</td></tr>
      ${Number(o.desconto) > 0 ? `<tr><td>Desconto</td><td class="dir">- ${brl(o.desconto)}</td></tr>` : ''}
      <tr class="total"><td>Total</td><td class="dir">${brl(o.total)}</td></tr>
    </table>
    ${o.observacoes ? `<h2>Observações</h2><p>${esc(o.observacoes)}</p>` : ''}
    ${aprovado}
    <div class="assinatura"><div>${esc(emp.nomeFantasia)}</div><div>De acordo — ${esc(o.chamado.cliente.nome)}</div></div>
  </body></html>`;
}
