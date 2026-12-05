import { Body, Controller, Get, HttpStatus, Injectable, Module, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { IsEnum, IsIn, IsOptional, IsString, IsUUID, Length, Matches } from 'class-validator';
import { Prisma, TipoDocumento } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AppError } from '../common/app-error';
import { Roles, UsuarioAtual, UsuarioJwt } from '../common/auth.decorators';
import { ListagemQuery, paginar, VazioUndefined } from '../common/dtos';
import { DocumentosModule, DocumentosService, VALIDADE_LINK_DIAS } from '../documentos/documentos.service';
import { OrcamentosModule } from '../orcamentos/orcamentos.controller';
import { OrcamentosService } from '../orcamentos/orcamentos.service';
import { CloudApiWhatsAppProvider, ManualWhatsAppProvider, normalizarTelefone, WhatsAppProvider } from './whatsapp.provider';

const ATENDIMENTO = ['admin', 'gestor', 'atendente', 'financeiro'] as const;

class EnviarDocumentoDto {
  @IsEnum(TipoDocumento) tipo: TipoDocumento;
  @IsUUID() id: string;
  @IsOptional() @VazioUndefined() @IsString() @Length(1, 1000) mensagem?: string;
}
class MensagemDto {
  @IsString() @Length(1, 4000) corpo: string;
  @IsOptional() @IsUUID() chamadoId?: string;
  @IsOptional() @IsUUID() osId?: string;
}
class NovaConversaDto {
  @IsOptional() @IsUUID() clienteId?: string;
  @Matches(/^\+?[\d\s()-]{10,20}$/, { message: 'telefone inválido' }) telefone: string;
}
class ConversasQuery extends ListagemQuery {
  @IsOptional() @IsIn(['aberta', 'arquivada']) status?: 'aberta' | 'arquivada';
}

const NOME_DOC: Record<TipoDocumento, string> = { orcamento: 'o orçamento', os: 'a ordem de serviço', nfse: 'a nota fiscal' };

@Injectable()
export class WhatsAppService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly provider: WhatsAppProvider,
    private readonly docs: DocumentosService,
    private readonly orcamentos: OrcamentosService,
  ) {}

  /** Uma conversa por telefone; associa ao cliente quando informado. */
  async conversa(telefone: string, clienteId?: string | null) {
    const tel = normalizarTelefone(telefone);
    return this.prisma.waConversa.upsert({
      where: { telefone: tel },
      create: { telefone: tel, clienteId },
      update: { status: 'aberta', ...(clienteId && { clienteId }) },
    });
  }

  private async registrar(
    conversaId: string,
    d: { corpo: string; usuarioId: string; documentoTipo?: TipoDocumento; documentoId?: string; chamadoId?: string | null; osId?: string | null },
  ) {
    const r = await this.provider.enviar({
      telefone: (await this.prisma.waConversa.findUniqueOrThrow({ where: { id: conversaId } })).telefone,
      texto: d.corpo,
    });
    const msg = await this.prisma.waMensagem.create({ data: { conversaId, direcao: 'saida', provider: this.provider.nome, ...d } });
    await this.prisma.waConversa.update({ where: { id: conversaId }, data: { ultimaEm: new Date() } });
    return { mensagem: msg, ...r };
  }

  enviarTexto(conversaId: string, d: MensagemDto, usuarioId: string) {
    return this.registrar(conversaId, { ...d, usuarioId });
  }

  /** RF-REF-026: envia PDF (link público temporário) e vincula a mensagem ao cliente/chamado/OS. */
  async enviarDocumento(d: EnviarDocumentoDto, usuarioId: string) {
    const alvo = await this.contexto(d.tipo, d.id);
    if (!alvo.cliente.telefone) throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'SEM_TELEFONE', 'Cliente sem telefone cadastrado.');
    const link = await this.docs.criarLink(d.tipo, d.id, usuarioId);
    const corpo = [
      d.mensagem ?? `Olá, ${alvo.cliente.nome.split(' ')[0]}! Segue ${NOME_DOC[d.tipo]} ${alvo.numero}.`,
      `PDF: ${link}`,
      `(link válido por ${VALIDADE_LINK_DIAS} dias)`,
    ].join('\n');
    const conversa = await this.conversa(alvo.cliente.telefone, alvo.cliente.id);
    const r = await this.registrar(conversa.id, { corpo, usuarioId, documentoTipo: d.tipo, documentoId: d.id, chamadoId: alvo.chamadoId, osId: alvo.osId });
    // Orçamento enviado ao cliente sai de rascunho (RF-REF-011).
    if (d.tipo === 'orcamento' && alvo.status === 'rascunho') await this.orcamentos.enviar(d.id, usuarioId);
    // LGPD: avisa (não bloqueia) envio a cliente sem consentimento de comunicação — documento solicitado pelo próprio cliente.
    return { ...r, conversaId: conversa.id, semConsentimento: !alvo.cliente.consentimentoComunicacao };
  }

  private async contexto(tipo: TipoDocumento, id: string) {
    const cliente = { select: { id: true, nome: true, telefone: true, consentimentoComunicacao: true } };
    if (tipo === 'orcamento') {
      const o = await this.prisma.orcamento.findUniqueOrThrow({ where: { id }, include: { chamado: { select: { id: true, cliente } } } });
      return { numero: o.numero, status: o.status, cliente: o.chamado.cliente, chamadoId: o.chamadoId, osId: null };
    }
    if (tipo === 'os') {
      const o = await this.prisma.os.findUniqueOrThrow({ where: { id }, include: { chamado: { select: { cliente } } } });
      return { numero: o.numero, status: o.status, cliente: o.chamado.cliente, chamadoId: o.chamadoId, osId: o.id };
    }
    const n = await this.prisma.nfse.findUniqueOrThrow({ where: { id }, include: { cliente } });
    return { numero: `nº ${n.numero}`, status: n.status, cliente: n.cliente, chamadoId: null, osId: n.osId };
  }
}

@Roles(...ATENDIMENTO)
@Controller('whatsapp')
export class WhatsAppController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly wa: WhatsAppService,
    private readonly provider: WhatsAppProvider,
  ) {}

  @Get('modo')
  modo() {
    return { provider: this.provider.nome };
  }

  @Get('conversas')
  async conversas(@Query() q: ConversasQuery) {
    const termo = q.q?.trim();
    const where: Prisma.WaConversaWhereInput = {
      status: q.status ?? 'aberta',
      ...(termo && { OR: [{ telefone: { contains: termo.replace(/\D/g, '') || termo } }, { cliente: { nome: { contains: termo, mode: 'insensitive' } } }] }),
    };
    const [itens, total] = await this.prisma.$transaction([
      this.prisma.waConversa.findMany({
        where,
        include: { cliente: { select: { id: true, nome: true } }, mensagens: { orderBy: { enviadoEm: 'desc' }, take: 1 } },
        orderBy: { ultimaEm: 'desc' },
        ...paginar(q),
      }),
      this.prisma.waConversa.count({ where }),
    ]);
    return { itens, total };
  }

  @Post('conversas')
  nova(@Body() dto: NovaConversaDto) {
    return this.wa.conversa(dto.telefone, dto.clienteId);
  }

  @Get('conversas/:id')
  conversa(@Param('id', ParseUUIDPipe) id: string) {
    return this.prisma.waConversa.findUniqueOrThrow({
      where: { id },
      include: { cliente: { select: { id: true, nome: true } }, mensagens: { orderBy: { enviadoEm: 'asc' } } },
    });
  }

  @Post('conversas/:id/mensagens')
  enviar(@Param('id', ParseUUIDPipe) id: string, @Body() dto: MensagemDto, @UsuarioAtual() u: UsuarioJwt) {
    return this.wa.enviarTexto(id, dto, u.sub);
  }

  /** Modo manual não lê o WhatsApp: o atendente pode registrar no histórico o que o cliente respondeu. */
  @Post('conversas/:id/recebida')
  async recebida(@Param('id', ParseUUIDPipe) id: string, @Body() dto: MensagemDto, @UsuarioAtual() u: UsuarioJwt) {
    const msg = await this.prisma.waMensagem.create({
      data: { conversaId: id, direcao: 'entrada', corpo: dto.corpo, chamadoId: dto.chamadoId, osId: dto.osId, provider: this.provider.nome, usuarioId: u.sub },
    });
    await this.prisma.waConversa.update({ where: { id }, data: { ultimaEm: new Date() } });
    return msg;
  }

  @Post('conversas/:id/arquivar')
  arquivar(@Param('id', ParseUUIDPipe) id: string) {
    return this.prisma.waConversa.update({ where: { id }, data: { status: 'arquivada' } });
  }

  @Post('enviar-documento')
  enviarDocumento(@Body() dto: EnviarDocumentoDto, @UsuarioAtual() u: UsuarioJwt) {
    return this.wa.enviarDocumento(dto, u.sub);
  }
}

@Module({
  imports: [DocumentosModule, OrcamentosModule],
  controllers: [WhatsAppController],
  providers: [
    WhatsAppService,
    // WHATSAPP_PROVIDER=cloud_api (fase 2); padrão manual.
    { provide: WhatsAppProvider, useClass: process.env.WHATSAPP_PROVIDER === 'cloud_api' ? CloudApiWhatsAppProvider : ManualWhatsAppProvider },
  ],
})
export class WhatsAppModule {}
