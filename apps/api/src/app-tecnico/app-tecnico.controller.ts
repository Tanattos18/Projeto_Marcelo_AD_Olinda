import { Body, Controller, Get, HttpException, Logger, Module, Post, Query } from '@nestjs/common';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsDateString, IsIn, IsObject, IsOptional, IsString, IsUUID, Length, Matches, ValidateNested } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { Roles, UsuarioAtual, UsuarioJwt } from '../common/auth.decorators';
import { OsModule } from '../os/os.controller';
import { OsService, escopoOs } from '../os/os.service';
import { ExecucaoService, RespostaChecklist } from '../os/execucao.service';
import { EstoqueModule } from '../estoque/estoque.controller';
import { EstoqueService } from '../estoque/estoque.service';

const TIPOS = ['iniciar', 'checklist', 'laudo', 'finalizar'] as const;
type TipoMutacao = (typeof TIPOS)[number];

class MutacaoDto {
  /** Id gerado no app (idempotência). */
  @IsString() @Length(8, 64) @Matches(/^[\w-]+$/) id: string;
  @IsIn(TIPOS) tipo: TipoMutacao;
  @IsUUID() osId: string;
  @IsOptional() @IsObject() dados?: Record<string, unknown>;
  @IsDateString() criadoEm: string;
}
class MutacoesDto {
  @IsArray() @ArrayMaxSize(200) @ValidateNested({ each: true }) @Type(() => MutacaoDto) mutacoes: MutacaoDto[];
}
class DownloadQuery {
  /** Dia de referência (AAAA-MM-DD); padrão hoje. Baixa de hoje até +6 dias, mais as em execução. */
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) data?: string;
}

export type ResultadoMutacao = { id: string; ok: boolean; erro?: string; conflito?: boolean; repetida?: boolean };

/**
 * Sincronização do app do técnico (F12, seção 5.9).
 * Download: OS do técnico no período. Upload: fila de mutações em ordem, idempotente por id.
 * RN-REF-015: checklist/laudo/fotos/assinatura do app vencem; estado administrativo (cancelada, reatribuída, finalizada) vence no servidor.
 */
@Roles('tecnico')
@Controller('app')
export class AppTecnicoController {
  private readonly logger = new Logger('AppSync');

  constructor(
    private readonly prisma: PrismaService,
    private readonly os: OsService,
    private readonly exec: ExecucaoService,
    private readonly estoque: EstoqueService,
  ) {}

  @Get('os')
  async download(@Query() q: DownloadQuery, @UsuarioAtual() u: UsuarioJwt) {
    const hoje = q.data ?? new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
    const de = new Date(`${hoje}T00:00:00-03:00`);
    const ate = new Date(de.getTime() + 7 * 86_400_000);
    const ordens = await this.prisma.os.findMany({
      where: {
        ...escopoOs(u),
        OR: [{ status: 'em_execucao' }, { status: { in: ['agendada', 'finalizada', 'cancelada'] }, agendadoPara: { gte: de, lt: ate } }],
      },
      select: {
        id: true, numero: true, status: true, agendadoPara: true, agendadoAte: true, diagnostico: true, solucao: true, assinaturaNome: true,
        alteradoEm: true,
        chamado: {
          select: {
            numero: true, descricao: true,
            cliente: { select: { nome: true, telefone: true } },
            local: { select: { apelido: true, enderecoJson: true, contato: true, acesso: true } },
            equipamento: { select: { tipo: true, marca: true, modelo: true, capacidade: true, serie: true } },
          },
        },
        itensServico: { select: { descricao: true, qtd: true } },
        itensPeca: { select: { descricao: true, qtd: true } },
        _count: { select: { fotos: true } },
      },
      orderBy: { agendadoPara: 'asc' },
    });
    return {
      servidorEm: new Date(),
      ordens: await Promise.all(ordens.map(async (o) => ({ ...o, checklist: await this.exec.checklist(o.id) }))),
    };
  }

  @Post('mutacoes')
  async mutacoes(@Body() dto: MutacoesDto, @UsuarioAtual() u: UsuarioJwt) {
    const resultados: ResultadoMutacao[] = [];
    for (const m of dto.mutacoes) {
      const ja = await this.prisma.appMutacao.findUnique({ where: { id: m.id } });
      if (ja) {
        resultados.push({ id: m.id, ok: ja.ok, erro: ja.erro ?? undefined, repetida: true });
        continue;
      }
      const r = await this.aplicar(m, u);
      await this.prisma.appMutacao.create({ data: { id: m.id, usuarioId: u.sub, tipo: m.tipo, osId: m.osId, ok: r.ok, erro: r.erro } });
      resultados.push(r);
    }
    return { resultados };
  }

  private async aplicar(m: MutacaoDto, u: UsuarioJwt): Promise<ResultadoMutacao> {
    // Estado administrativo vence no servidor: OS reatribuída/cancelada não aceita nada do app.
    const os = await this.prisma.os.findFirst({ where: { id: m.osId, ...escopoOs(u) } });
    if (!os) return { id: m.id, ok: false, conflito: true, erro: 'OS não está mais com você (reatribuída ou removida).' };
    if (os.status === 'cancelada') return { id: m.id, ok: false, conflito: true, erro: 'OS cancelada pelo escritório.' };
    try {
      switch (m.tipo) {
        case 'iniciar':
          if (os.status === 'agendada') await this.os.iniciar(m.osId, u);
          break;
        case 'checklist':
          await this.exec.salvarChecklist(m.osId, (m.dados?.respostas ?? []) as RespostaChecklist[], u);
          break;
        case 'laudo':
          await this.exec.salvarLaudo(m.osId, { diagnostico: m.dados?.diagnostico as string, solucao: m.dados?.solucao as string }, u);
          break;
        case 'finalizar':
          if (os.status !== 'finalizada') await this.exec.finalizar(m.osId, u, (tx) => this.estoque.baixarOs(tx, m.osId, u.sub));
          break;
      }
      return { id: m.id, ok: true };
    } catch (e) {
      if (e instanceof HttpException) {
        const corpo = e.getResponse() as { code?: string; message?: string };
        return { id: m.id, ok: false, conflito: corpo.code === 'OS_ENCERRADA', erro: corpo.message ?? e.message };
      }
      this.logger.error(e);
      throw e; // erro inesperado: o app tenta de novo depois (não grava como processada)
    }
  }
}

@Module({ imports: [OsModule, EstoqueModule], controllers: [AppTecnicoController] })
export class AppTecnicoModule {}
