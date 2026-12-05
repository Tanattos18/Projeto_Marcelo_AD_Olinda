import { Controller, Get, HttpStatus, Injectable, Module, Param, Res, StreamableFile } from '@nestjs/common';
import { TipoDocumento } from '@prisma/client';
import type { Response } from 'express';
import type { Readable } from 'node:stream';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { AppError } from '../common/app-error';
import { Public } from '../common/auth.decorators';
import { gerarToken, hashToken } from '../common/tokens';
import { OrcamentosModule } from '../orcamentos/orcamentos.controller';
import { OrcamentosService } from '../orcamentos/orcamentos.service';
import { OsModule } from '../os/os.controller';
import { ExecucaoController } from '../os/execucao.controller';

export const VALIDADE_LINK_DIAS = 7;

/** PDFs de orçamento, OS e NFS-e — para links públicos (WhatsApp) e para o portal do cliente. */
@Injectable()
export class DocumentosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly orcamentos: OrcamentosService,
    private readonly execucao: ExecucaoController,
  ) {}

  async pdf(tipo: TipoDocumento, id: string): Promise<{ nome: string; conteudo: Buffer | Readable }> {
    if (tipo === 'orcamento') {
      const r = await this.orcamentos.gerarPdf(id);
      return { nome: r.numero, conteudo: r.pdf };
    }
    if (tipo === 'os') {
      const r = await this.execucao.pdfDaOs(id, null);
      return { nome: r.numero, conteudo: r.buffer };
    }
    const n = await this.prisma.nfse.findUniqueOrThrow({ where: { id } });
    if (!n.pdfUrl) throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'NFS-e sem PDF.');
    return { nome: `nfse-${n.numero}`, conteudo: await this.storage.ler(n.pdfUrl) };
  }

  /** Link público com token aleatório (só o hash no banco), válido por 7 dias. */
  async criarLink(tipo: TipoDocumento, entidadeId: string, usuarioId: string) {
    const { token, hash } = gerarToken();
    await this.prisma.documentoPublico.create({
      data: { tokenHash: hash, tipo, entidadeId, expiraEm: new Date(Date.now() + VALIDADE_LINK_DIAS * 86_400_000), criadoPor: usuarioId },
    });
    return `${process.env.WEB_URL}/d/${token}`;
  }

  async porToken(token: string) {
    const d = await this.prisma.documentoPublico.findUnique({ where: { tokenHash: hashToken(token) } });
    if (!d || d.expiraEm < new Date()) throw new AppError(HttpStatus.GONE, 'LINK_EXPIRADO', 'Link inválido ou expirado. Peça um novo à empresa.');
    await this.prisma.documentoPublico.update({ where: { id: d.id }, data: { acessos: { increment: 1 } } });
    return this.pdf(d.tipo, d.entidadeId);
  }
}

@Controller('publico/documentos')
export class DocumentosPublicosController {
  constructor(private readonly docs: DocumentosService) {}

  @Public()
  @Get(':token')
  async baixar(@Param('token') token: string, @Res({ passthrough: true }) res: Response) {
    const { nome, conteudo } = await this.docs.porToken(token);
    res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="${nome}.pdf"` });
    return Buffer.isBuffer(conteudo) ? new StreamableFile(conteudo) : new StreamableFile(conteudo);
  }
}

@Module({
  imports: [OrcamentosModule, OsModule],
  controllers: [DocumentosPublicosController],
  providers: [DocumentosService],
  exports: [DocumentosService],
})
export class DocumentosModule {}
