import { Injectable, Logger } from '@nestjs/common';

/** Código IBGE de Goiânia (prestador e padrão do tomador quando o endereço não traz o código). */
export const IBGE_GOIANIA = '5208707';

export interface DadosEmissao {
  referencia: string;
  dataEmissao: Date;
  prestador: { cnpj: string; inscricaoMunicipal: string; codigoMunicipio: string };
  tomador: {
    cpfCnpj: string;
    nome: string;
    email?: string | null;
    endereco: { logradouro: string; numero: string; complemento?: string; bairro: string; codigoMunicipio: string; uf: string; cep: string };
  };
  servico: { valor: string; discriminacao: string; itemListaServico: string; codigoTributarioMunicipio?: string; aliquota: number; issRetido: boolean };
  optanteSimples: boolean;
}

export interface ResultadoNfse {
  status: 'processando' | 'autorizada' | 'erro' | 'cancelada';
  numero?: string;
  serie?: string;
  codigoVerificacao?: string;
  emitidaEm?: Date;
  /** Conteúdo ou URL do XML/PDF (o serviço baixa e guarda no storage). */
  xml?: Buffer | string;
  pdf?: Buffer | string;
  mensagem?: string;
}

/** Contrato com o emissor de NFS-e (RF-REF-024). Trocar de provedor = nova implementação desta classe. */
export abstract class NfseProvider {
  abstract readonly nome: string;
  abstract emitir(d: DadosEmissao): Promise<ResultadoNfse>;
  abstract consultar(referencia: string): Promise<ResultadoNfse>;
  abstract cancelar(referencia: string, justificativa: string): Promise<ResultadoNfse>;
}

/**
 * Emissor simulado: autoriza na hora e gera XML "sem valor fiscal". Padrão em dev/demonstração
 * (NFSE_PROVIDER=simulado). Nunca usar em produção.
 */
@Injectable()
export class SimuladoNfseProvider extends NfseProvider {
  readonly nome = 'simulado';
  private seq = 0;

  async emitir(d: DadosEmissao): Promise<ResultadoNfse> {
    const numero = String(Date.now()).slice(-6) + String(++this.seq);
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<!-- NFS-e SIMULADA - SEM VALOR FISCAL -->
<CompNfse><Nfse><InfNfse>
  <Numero>${numero}</Numero><CodigoVerificacao>SIM${d.referencia.slice(-6).toUpperCase()}</CodigoVerificacao>
  <DataEmissao>${d.dataEmissao.toISOString()}</DataEmissao>
  <Servico><Valores><ValorServicos>${d.servico.valor}</ValorServicos><Aliquota>${d.servico.aliquota}</Aliquota></Valores>
  <ItemListaServico>${d.servico.itemListaServico}</ItemListaServico><Discriminacao>${d.servico.discriminacao.replace(/[<&>]/g, '')}</Discriminacao>
  <CodigoMunicipio>${d.prestador.codigoMunicipio}</CodigoMunicipio></Servico>
  <PrestadorServico><Cnpj>${d.prestador.cnpj}</Cnpj><InscricaoMunicipal>${d.prestador.inscricaoMunicipal}</InscricaoMunicipal></PrestadorServico>
  <TomadorServico><CpfCnpj>${d.tomador.cpfCnpj}</CpfCnpj><RazaoSocial>${d.tomador.nome.replace(/[<&>]/g, '')}</RazaoSocial></TomadorServico>
</InfNfse></Nfse></CompNfse>`;
    return { status: 'autorizada', numero, serie: 'SIM', codigoVerificacao: `SIM${d.referencia.slice(-6).toUpperCase()}`, emitidaEm: new Date(), xml: Buffer.from(xml) };
  }

  async consultar(): Promise<ResultadoNfse> {
    return { status: 'autorizada' };
  }

  async cancelar(): Promise<ResultadoNfse> {
    return { status: 'cancelada' };
  }
}

/**
 * Focus NFe (API v2). NFSE_PROVIDER=focus, FOCUS_NFE_TOKEN, FOCUS_NFE_AMBIENTE=homologacao|producao.
 * shortcut: implementado pela documentação pública da Focus, sem token para testar; homologar em Goiânia antes do go-live.
 */
@Injectable()
export class FocusNfeProvider extends NfseProvider {
  readonly nome = 'focus';
  private readonly logger = new Logger('FocusNfe');
  private readonly base =
    process.env.FOCUS_NFE_AMBIENTE === 'producao' ? 'https://api.focusnfe.com.br' : 'https://homologacao.focusnfe.com.br';
  private readonly auth = `Basic ${Buffer.from(`${process.env.FOCUS_NFE_TOKEN ?? ''}:`).toString('base64')}`;

  private async chamar(metodo: string, caminho: string, corpo?: object) {
    const r = await fetch(`${this.base}${caminho}`, {
      method: metodo,
      headers: { authorization: this.auth, 'content-type': 'application/json' },
      body: corpo ? JSON.stringify(corpo) : undefined,
    });
    const json = await r.json().catch(() => ({}));
    if (!r.ok && r.status !== 422) this.logger.warn(`${metodo} ${caminho} → ${r.status} ${JSON.stringify(json)}`);
    return json as Record<string, unknown>;
  }

  private converter(j: Record<string, unknown>): ResultadoNfse {
    const erros = (j.erros as { mensagem: string }[] | undefined)?.map((e) => e.mensagem).join('; ');
    const mapa: Record<string, ResultadoNfse['status']> = {
      processando_autorizacao: 'processando',
      autorizado: 'autorizada',
      erro_autorizacao: 'erro',
      cancelado: 'cancelada',
    };
    return {
      status: mapa[String(j.status)] ?? 'erro',
      numero: j.numero as string | undefined,
      codigoVerificacao: j.codigo_verificacao as string | undefined,
      emitidaEm: j.data_emissao ? new Date(String(j.data_emissao)) : undefined,
      xml: j.caminho_xml_nota_fiscal ? `${this.base}${j.caminho_xml_nota_fiscal}` : undefined,
      pdf: (j.url as string | undefined) ?? undefined,
      mensagem: erros ?? (j.mensagem as string | undefined),
    };
  }

  async emitir(d: DadosEmissao) {
    const doc = d.tomador.cpfCnpj.length === 11 ? { cpf: d.tomador.cpfCnpj } : { cnpj: d.tomador.cpfCnpj };
    const r = await this.chamar('POST', `/v2/nfse?ref=${encodeURIComponent(d.referencia)}`, {
      data_emissao: d.dataEmissao.toISOString(),
      natureza_operacao: '1',
      optante_simples_nacional: d.optanteSimples,
      prestador: { cnpj: d.prestador.cnpj, inscricao_municipal: d.prestador.inscricaoMunicipal, codigo_municipio: d.prestador.codigoMunicipio },
      tomador: {
        ...doc,
        razao_social: d.tomador.nome,
        email: d.tomador.email ?? undefined,
        endereco: {
          logradouro: d.tomador.endereco.logradouro,
          numero: d.tomador.endereco.numero,
          complemento: d.tomador.endereco.complemento,
          bairro: d.tomador.endereco.bairro,
          codigo_municipio: d.tomador.endereco.codigoMunicipio,
          uf: d.tomador.endereco.uf,
          cep: d.tomador.endereco.cep,
        },
      },
      servico: {
        aliquota: d.servico.aliquota,
        discriminacao: d.servico.discriminacao,
        iss_retido: d.servico.issRetido,
        item_lista_servico: d.servico.itemListaServico,
        codigo_tributario_municipio: d.servico.codigoTributarioMunicipio,
        valor_servicos: Number(d.servico.valor),
      },
    });
    return this.converter(r);
  }

  async consultar(referencia: string) {
    return this.converter(await this.chamar('GET', `/v2/nfse/${encodeURIComponent(referencia)}`));
  }

  async cancelar(referencia: string, justificativa: string) {
    return this.converter(await this.chamar('DELETE', `/v2/nfse/${encodeURIComponent(referencia)}`, { justificativa }));
  }
}
