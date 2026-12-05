import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { Cliente, EmpresaConfig, Nfse, Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { formatarCpfCnpj } from '@refrigeracao/shared';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { StorageService } from '../storage/storage.service';
import { brl, CSS, dataBR, esc, PdfService } from '../pdf/pdf.service';
import { AppError } from '../common/app-error';
import { cabecalhoEmpresa, enderecoTexto } from '../orcamentos/orcamento.pdf';
import { IBGE_GOIANIA, NfseProvider, ResultadoNfse } from './nfse.provider';

export type ConfigNfse = { optanteSimples: boolean; aliquotaIss: number; codigoTributarioMunicipio?: string; incluirPecas: boolean };
type Endereco = { logradouro: string; numero: string; complemento?: string; bairro: string; cidade: string; uf: string; cep: string; ibge?: string };

const D = Prisma.Decimal;
const invalido = (msg: string, details?: unknown) => new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'NFSE_INVALIDA', msg, details);

@Injectable()
export class NfseService {
  private readonly logger = new Logger('Nfse');

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly storage: StorageService,
    private readonly pdf: PdfService,
    private readonly provider: NfseProvider,
  ) {}

  private async config() {
    const emp = await this.prisma.empresaConfig.findUniqueOrThrow({ where: { id: 1 } });
    const cfg = emp.nfseJson as Partial<ConfigNfse> | null;
    const faltando = [
      !emp.inscricaoMunicipal && 'inscrição municipal da empresa',
      cfg?.aliquotaIss == null && 'alíquota de ISS',
      cfg?.optanteSimples == null && 'regime (Simples Nacional sim/não)',
    ].filter(Boolean);
    if (faltando.length) {
      throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'NFSE_NAO_CONFIGURADA', `Configure em Configurações: ${faltando.join(', ')}.`, { faltando });
    }
    return { emp, cfg: { incluirPecas: true, ...cfg } as ConfigNfse };
  }

  /** RN-REF-007: tomador com endereço completo. */
  private validarCliente(c: Cliente) {
    const e = c.enderecoJson as Partial<Endereco>;
    const faltando = (['logradouro', 'numero', 'bairro', 'cidade', 'uf', 'cep'] as const).filter((k) => !e?.[k]);
    if (faltando.length) throw invalido(`Endereço do cliente incompleto: ${faltando.join(', ')}.`, { faltando });
  }

  /** NFS-e de uma OS finalizada. Valor = serviços (+ peças, se configurado) − desconto. */
  async emitirDaOs(osId: string, usuarioId: string) {
    const { emp, cfg } = await this.config();
    const os = await this.prisma.os.findUniqueOrThrow({
      where: { id: osId },
      include: { chamado: { include: { cliente: true } }, itensServico: { include: { servico: true } }, itensPeca: true },
    });
    if (os.status !== 'finalizada') throw new AppError(HttpStatus.CONFLICT, 'OS_NAO_FINALIZADA', 'Só OS finalizada emite NFS-e.');
    if (await this.prisma.nfse.count({ where: { osId, status: { in: ['processando', 'autorizada'] } } })) {
      throw new AppError(HttpStatus.CONFLICT, 'NFSE_JA_EMITIDA', 'Esta OS já tem NFS-e ativa.');
    }
    this.validarCliente(os.chamado.cliente);
    if (!os.itensServico.length) throw invalido('A OS não tem serviço para a NFS-e.');
    // RN-REF-007: serviço com código fiscal; uma NFS-e leva um único item da lista de serviços.
    const semCodigo = os.itensServico.filter((i) => !i.servico.codigoFiscal).map((i) => i.descricao);
    if (semCodigo.length) throw invalido(`Serviço sem código fiscal: ${semCodigo.join(', ')}. Cadastre em Serviços.`, { semCodigo });
    const codigos = [...new Set(os.itensServico.map((i) => i.servico.codigoFiscal!))];
    if (codigos.length > 1) throw invalido(`A OS tem serviços com códigos fiscais diferentes (${codigos.join(', ')}); emita notas avulsas separadas.`);

    const servicos = os.itensServico.reduce((s, i) => s.add(i.total), new D(0));
    const pecas = os.itensPeca.reduce((s, i) => s.add(i.total), new D(0));
    const valor = (cfg.incluirPecas ? servicos.add(pecas) : servicos).sub(os.desconto);
    if (valor.lte(0)) throw invalido('Valor da NFS-e precisa ser maior que zero.');
    const linhas = [
      ...os.itensServico.map((i) => `${i.descricao} (${Number(i.qtd)} x ${brl(i.precoUnit)})`),
      ...(cfg.incluirPecas ? os.itensPeca.map((i) => `Peça aplicada: ${i.descricao} (${Number(i.qtd)} x ${brl(i.precoUnit)})`) : []),
      ...(Number(os.desconto) > 0 ? [`Desconto: ${brl(os.desconto)}`] : []),
      `Ref. OS ${os.numero}`,
    ];
    return this.emitir({ osId, cliente: os.chamado.cliente, valor, discriminacao: linhas.join('; '), codigoFiscal: codigos[0] }, emp, cfg, usuarioId);
  }

  /** NFS-e avulsa (sem OS). */
  async emitirAvulsa(d: { clienteId: string; discriminacao: string; valor: number; codigoFiscal: string }, usuarioId: string) {
    const { emp, cfg } = await this.config();
    const cliente = await this.prisma.cliente.findUniqueOrThrow({ where: { id: d.clienteId } });
    this.validarCliente(cliente);
    return this.emitir({ cliente, valor: new D(d.valor), discriminacao: d.discriminacao, codigoFiscal: d.codigoFiscal }, emp, cfg, usuarioId);
  }

  private async emitir(
    d: { osId?: string; cliente: Cliente; valor: Prisma.Decimal; discriminacao: string; codigoFiscal: string },
    emp: EmpresaConfig,
    cfg: ConfigNfse,
    usuarioId: string,
  ) {
    const end = d.cliente.enderecoJson as Endereco;
    const nota = await this.prisma.nfse.create({
      data: {
        referencia: `nfse-${randomUUID()}`,
        provider: this.provider.nome,
        osId: d.osId,
        clienteId: d.cliente.id,
        valor: d.valor,
        discriminacao: d.discriminacao,
        codigoFiscal: d.codigoFiscal,
        criadoPor: usuarioId,
        alteradoPor: usuarioId,
      },
    });
    let r: ResultadoNfse;
    try {
      r = await this.provider.emitir({
        referencia: nota.referencia,
        dataEmissao: new Date(),
        prestador: { cnpj: emp.cnpj, inscricaoMunicipal: emp.inscricaoMunicipal!, codigoMunicipio: IBGE_GOIANIA },
        tomador: {
          cpfCnpj: d.cliente.cpfCnpj,
          nome: d.cliente.nome,
          email: d.cliente.email,
          endereco: {
            ...end,
            codigoMunicipio: end.ibge ?? (/^goi[aâ]nia$/i.test(end.cidade) ? IBGE_GOIANIA : ''),
          },
        },
        servico: {
          valor: d.valor.toFixed(2),
          discriminacao: d.discriminacao,
          itemListaServico: d.codigoFiscal,
          codigoTributarioMunicipio: cfg.codigoTributarioMunicipio,
          aliquota: cfg.aliquotaIss,
          issRetido: false,
        },
        optanteSimples: cfg.optanteSimples,
      });
    } catch (e) {
      this.logger.error(e);
      r = { status: 'erro', mensagem: 'Falha de comunicação com o emissor. Tente atualizar.' };
    }
    const salva = await this.aplicar(nota, r, emp, d.cliente);
    await this.audit.log({ entidade: 'nfse', entidadeId: nota.id, acao: 'emitida', dadosDepois: salva, usuarioId });
    return salva;
  }

  /** Grava o resultado do provedor e guarda XML/PDF no storage (CA-REF-005). */
  private async aplicar(nota: Nfse, r: ResultadoNfse, emp?: EmpresaConfig, cliente?: Cliente) {
    const dados: Prisma.NfseUpdateInput = {
      status: r.status,
      numero: r.numero ?? nota.numero,
      serie: r.serie ?? nota.serie,
      codigoVerificacao: r.codigoVerificacao ?? nota.codigoVerificacao,
      emitidaEm: r.emitidaEm ?? nota.emitidaEm,
      mensagemErro: r.status === 'erro' ? (r.mensagem ?? 'Erro na autorização.') : null,
    };
    if (r.status === 'autorizada') {
      if (r.xml && !nota.xmlUrl) dados.xmlUrl = await this.guardar(nota.id, r.xml, 'application/xml');
      if (!nota.pdfUrl) {
        const pdf = r.pdf ?? (await this.pdfSimulado({ ...nota, numero: r.numero ?? nota.numero, codigoVerificacao: r.codigoVerificacao ?? nota.codigoVerificacao, emitidaEm: r.emitidaEm ?? nota.emitidaEm }, emp, cliente));
        if (pdf) dados.pdfUrl = await this.guardar(nota.id, pdf, 'application/pdf');
      }
    }
    return this.prisma.nfse.update({ where: { id: nota.id }, data: dados });
  }

  /** Conteúdo (Buffer) ou URL do provedor → chave no storage. */
  private async guardar(id: string, conteudo: Buffer | string, tipo: string) {
    const buf = typeof conteudo === 'string' ? Buffer.from(await (await fetch(conteudo)).arrayBuffer()) : conteudo;
    return this.storage.salvar(`nfse/${id}`, buf, tipo);
  }

  /** DANFSE do emissor simulado, marcado como sem valor fiscal. */
  private async pdfSimulado(n: Nfse, emp?: EmpresaConfig, cliente?: Cliente) {
    if (this.provider.nome !== 'simulado' || !emp || !cliente) return undefined;
    const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><style>${CSS}
      .marca{position:fixed;top:40%;left:5%;font-size:56px;color:rgba(220,38,38,.15);transform:rotate(-25deg)}</style></head><body>
      <div class="marca">SIMULADA — SEM VALOR FISCAL</div>
      ${cabecalhoEmpresa(emp, 'NFS-e', `<b>Nº ${esc(n.numero)}</b><br>Verificação ${esc(n.codigoVerificacao)}<br>${dataBR(n.emitidaEm ?? new Date(), true)}`)}
      <h2>Tomador</h2><p><b>${esc(cliente.nome)}</b> — ${esc(formatarCpfCnpj(cliente.cpfCnpj))}<br>${esc(enderecoTexto(cliente.enderecoJson))}</p>
      <h2>Serviço (item ${esc(n.codigoFiscal)})</h2><p>${esc(n.discriminacao)}</p>
      <table style="width:45%;margin-left:auto"><tr class="total"><td>Valor dos serviços</td><td class="dir">${brl(n.valor)}</td></tr></table>
    </body></html>`;
    return this.pdf.gerar(html);
  }

  /** Consulta o provedor (notas em processamento). */
  async atualizar(id: string) {
    const nota = await this.prisma.nfse.findUniqueOrThrow({ where: { id } });
    if (nota.status !== 'processando' && nota.status !== 'erro') return nota;
    const [emp, cliente] = await Promise.all([
      this.prisma.empresaConfig.findUnique({ where: { id: 1 } }),
      this.prisma.cliente.findUnique({ where: { id: nota.clienteId } }),
    ]);
    return this.aplicar(nota, await this.provider.consultar(nota.referencia), emp ?? undefined, cliente ?? undefined);
  }

  /** RN-REF-008: cancelamento exige motivo e gestor (garantido no controller). */
  async cancelar(id: string, motivo: string, usuarioId: string) {
    const nota = await this.prisma.nfse.findUniqueOrThrow({ where: { id } });
    if (nota.status !== 'autorizada') throw new AppError(HttpStatus.CONFLICT, 'NFSE_NAO_AUTORIZADA', 'Só NFS-e autorizada pode ser cancelada.');
    const r = await this.provider.cancelar(nota.referencia, motivo);
    if (r.status !== 'cancelada') throw new AppError(HttpStatus.BAD_GATEWAY, 'CANCELAMENTO_RECUSADO', r.mensagem ?? 'O emissor recusou o cancelamento.');
    const depois = await this.prisma.nfse.update({
      where: { id },
      data: { status: 'cancelada', canceladaMotivo: motivo, canceladaEm: new Date(), alteradoPor: usuarioId },
    });
    await this.audit.log({ entidade: 'nfse', entidadeId: id, acao: 'cancelada', dadosAntes: nota, dadosDepois: depois, usuarioId });
    return depois;
  }
}
