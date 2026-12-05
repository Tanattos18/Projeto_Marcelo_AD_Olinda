import { Body, Controller, Get, HttpStatus, Module, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { IsString, Length } from 'class-validator';
import { randomInt } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AppError } from '../common/app-error';
import { Roles, UsuarioAtual, UsuarioJwt } from '../common/auth.decorators';

class AnonimizarDto {
  /** Confirmação explícita: digitar ANONIMIZAR. */
  @IsString() @Length(10, 10) confirmacao: string;
  @IsString() @Length(5, 500) motivo: string;
}

/** Documento fictício que passa no formato do banco (14 dígitos, prefixo 99) e não colide na prática. */
const docAnonimo = () => `99${Array.from({ length: 12 }, () => randomInt(10)).join('')}`;

/**
 * LGPD (seção 6): exportação dos dados do titular e anonimização na exclusão.
 * NFS-e e valores financeiros ficam (obrigação fiscal/contábil); dados de contato e identificação saem.
 */
@Roles('admin', 'gestor')
@Controller('clientes/:id/lgpd')
export class LgpdController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** Direito de acesso: tudo o que o sistema guarda do cliente, em JSON. */
  @Get('exportar')
  async exportar(@Param('id', ParseUUIDPipe) id: string) {
    const cliente = await this.prisma.cliente.findUniqueOrThrow({
      where: { id },
      include: {
        locais: { include: { equipamentos: true } },
        chamados: { include: { historico: true, orcamentos: { include: { itens: true } }, ordens: { include: { itensServico: true, itensPeca: true } } } },
        notas: true,
        conversas: { include: { mensagens: true } },
        usuarios: { select: { id: true, nome: true, email: true, criadoEm: true, ativo: true } },
      },
    });
    const comentarios = await this.prisma.comentario.findMany({ where: { entidade: 'chamado', entidadeId: { in: cliente.chamados.map((c) => c.id) }, visivelCliente: true } });
    await this.audit.log({ entidade: 'cliente', entidadeId: id, acao: 'lgpd_exportado' });
    return { geradoEm: new Date(), cliente, comentarios };
  }

  /** Exclusão LGPD = anonimização irreversível; histórico de serviço e fiscal continua sem identificar a pessoa. */
  @Post('anonimizar')
  async anonimizar(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AnonimizarDto, @UsuarioAtual() u: UsuarioJwt) {
    if (dto.confirmacao !== 'ANONIMIZAR') throw new AppError(HttpStatus.BAD_REQUEST, 'CONFIRMACAO', 'Digite ANONIMIZAR para confirmar.');
    return this.prisma.$transaction(async (tx) => {
      const c = await tx.cliente.findUniqueOrThrow({ where: { id }, include: { locais: true } });
      const end = c.enderecoJson as { cidade?: string; uf?: string };
      // Mantém só cidade/UF (estatística regional); sem rua, número, CEP.
      const enderecoAnonimo = { logradouro: '-', numero: '-', bairro: '-', cidade: end.cidade ?? '-', uf: end.uf ?? '--', cep: '00000000' };
      await tx.cliente.update({
        where: { id },
        data: {
          nome: 'Cliente anonimizado',
          nomeFantasia: null,
          cpfCnpj: docAnonimo(),
          email: null,
          telefone: null,
          obs: null,
          enderecoJson: enderecoAnonimo,
          consentimentoComunicacao: false,
          consentimentoEm: null,
          ativo: false,
          alteradoPor: u.sub,
        },
      });
      await tx.local.updateMany({ where: { clienteId: id }, data: { enderecoJson: enderecoAnonimo, contato: null, acesso: null, ativo: false } });
      // Logins do portal: desativados, e-mail trocado, sessões derrubadas.
      for (const usr of await tx.usuario.findMany({ where: { clienteId: id } })) {
        await tx.usuario.update({ where: { id: usr.id }, data: { nome: 'Usuário anonimizado', email: `anonimo-${usr.id}@anonimizado.invalid`, ativo: false } });
        await tx.refreshToken.updateMany({ where: { usuarioId: usr.id, revogadoEm: null }, data: { revogadoEm: new Date() } });
      }
      await tx.portalConvite.updateMany({ where: { clienteId: id }, data: { email: 'anonimizado@anonimizado.invalid', usadoEm: new Date() } });
      // Conversas de WhatsApp: telefone e conteúdo removidos.
      const conversas = await tx.waConversa.findMany({ where: { clienteId: id }, select: { id: true } });
      await tx.waMensagem.updateMany({ where: { conversaId: { in: conversas.map((x) => x.id) } }, data: { corpo: '[removido - LGPD]' } });
      for (const conv of conversas) await tx.waConversa.update({ where: { id: conv.id }, data: { telefone: `anon-${conv.id}`, status: 'arquivada' } });
      // Registro da ação sem dados pessoais (dados_antes ficaria com o que acabamos de apagar).
      await this.audit.log({ entidade: 'cliente', entidadeId: id, acao: 'lgpd_anonimizado', dadosDepois: { motivo: dto.motivo } }, tx);
      return { anonimizado: true };
    });
  }
}

@Module({ controllers: [LgpdController] })
export class LgpdModule {}
