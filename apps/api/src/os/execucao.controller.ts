import {
  Body, Controller, Get, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Put, Res, StreamableFile, UploadedFile, UploadedFiles, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import { Transform, Type } from 'class-transformer';
import { IsArray, IsBoolean, IsEnum, IsIn, IsOptional, IsString, Length, MaxLength, ValidateNested } from 'class-validator';
import { TipoFoto } from '@prisma/client';
import type { Response } from 'express';
import type { Readable } from 'node:stream';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService, TAMANHO_MAX } from '../storage/storage.service';
import { PdfService } from '../pdf/pdf.service';
import { AppError } from '../common/app-error';
import { Roles, UsuarioAtual, UsuarioJwt } from '../common/auth.decorators';
import { INTERNOS, VazioUndefined } from '../common/dtos';
import { ExecucaoService } from './execucao.service';
import { escopoOs } from './os.service';
import { osHtml } from './os.pdf';
import { EstoqueService } from '../estoque/estoque.service';

class RespostaDto {
  @IsString() @Length(1, 300) pergunta: string;
  @IsOptional() @IsIn(['ok', 'nao_ok', 'na', null]) resposta: 'ok' | 'nao_ok' | 'na' | null;
  @IsOptional() @IsString() @MaxLength(500) obs?: string;
}
class ChecklistDto {
  @IsArray() @ValidateNested({ each: true }) @Type(() => RespostaDto) respostas: RespostaDto[];
}
class LaudoDto {
  @IsOptional() @VazioUndefined() @IsString() @MaxLength(5000) diagnostico?: string;
  @IsOptional() @VazioUndefined() @IsString() @MaxLength(5000) solucao?: string;
}
/** Campos de multipart chegam como texto. */
class FotosDto {
  @IsEnum(TipoFoto) tipo: TipoFoto;
  @IsOptional() @Transform(({ value }) => value === true || value === 'true') @IsBoolean() criadoOffline?: boolean;
  @IsOptional() @IsString() @MaxLength(100) idCliente?: string;
}
class AssinaturaDto {
  @IsString() @Length(2, 120) nome: string;
}
class ReabrirDto {
  @IsString() @Length(5, 1000) motivo: string;
}

const paraBuffer = async (s: Readable) => {
  const partes: Buffer[] = [];
  for await (const p of s) partes.push(Buffer.from(p));
  return Buffer.concat(partes);
};

@Roles(...INTERNOS)
@Controller('os/:id')
export class ExecucaoController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly exec: ExecucaoService,
    private readonly storage: StorageService,
    private readonly pdf: PdfService,
    private readonly estoque: EstoqueService,
  ) {}

  /** Tudo da execução: checklist montado, fotos, reaberturas. */
  @Get('execucao')
  async execucao(@Param('id', ParseUUIDPipe) id: string, @UsuarioAtual() u: UsuarioJwt) {
    const os = await this.prisma.os.findFirst({
      where: { id, ...escopoOs(u) },
      select: {
        diagnostico: true, solucao: true, assinaturaUrl: true, assinaturaNome: true,
        fotos: { orderBy: { criadoEm: 'asc' }, select: { id: true, tipo: true, criadoOffline: true, criadoEm: true } },
        reaberturas: { orderBy: { criadoEm: 'asc' } },
      },
    });
    if (!os) throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'OS não encontrada.');
    const { assinaturaUrl, ...resto } = os;
    return { ...resto, assinada: !!assinaturaUrl, checklist: await this.exec.checklist(id) };
  }

  @Put('checklist')
  checklist(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ChecklistDto, @UsuarioAtual() u: UsuarioJwt) {
    return this.exec.salvarChecklist(id, dto.respostas, u);
  }

  @Patch('laudo')
  laudo(@Param('id', ParseUUIDPipe) id: string, @Body() dto: LaudoDto, @UsuarioAtual() u: UsuarioJwt) {
    return this.exec.salvarLaudo(id, dto, u);
  }

  @Post('fotos')
  @UseInterceptors(FilesInterceptor('fotos', 10, { limits: { fileSize: TAMANHO_MAX } }))
  fotos(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: FotosDto,
    @UploadedFiles() arquivos: Express.Multer.File[],
    @UsuarioAtual() u: UsuarioJwt,
  ) {
    return this.exec.adicionarFotos(id, dto.tipo, arquivos ?? [], u, dto);
  }

  @Get('fotos/:fotoId')
  async foto(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('fotoId', ParseUUIDPipe) fotoId: string,
    @UsuarioAtual() u: UsuarioJwt,
    @Res({ passthrough: true }) res: Response,
  ) {
    const f = await this.prisma.osFoto.findFirst({ where: { id: fotoId, os: { id, ...escopoOs(u) } } });
    if (!f) throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Foto não encontrada.');
    res.set({ 'Content-Type': f.contentType });
    return new StreamableFile(await this.storage.ler(f.chave));
  }

  @Post('assinatura')
  @UseInterceptors(FileInterceptor('assinatura', { limits: { fileSize: TAMANHO_MAX } }))
  assinar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AssinaturaDto,
    @UploadedFile() arquivo: Express.Multer.File,
    @UsuarioAtual() u: UsuarioJwt,
  ) {
    return this.exec.assinar(id, arquivo, dto.nome, u);
  }

  @Get('assinatura')
  async assinatura(@Param('id', ParseUUIDPipe) id: string, @UsuarioAtual() u: UsuarioJwt, @Res({ passthrough: true }) res: Response) {
    const os = await this.prisma.os.findFirst({ where: { id, ...escopoOs(u) } });
    if (!os?.assinaturaUrl) throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Sem assinatura.');
    res.set({ 'Content-Type': 'image/png' });
    return new StreamableFile(await this.storage.ler(os.assinaturaUrl));
  }

  @Post('finalizar')
  finalizar(@Param('id', ParseUUIDPipe) id: string, @UsuarioAtual() u: UsuarioJwt) {
    // Baixa de estoque na mesma transação da finalização (CA-REF-003).
    return this.exec.finalizar(id, u, (tx) => this.estoque.baixarOs(tx, id, u.sub));
  }

  @Roles('admin', 'gestor')
  @Post('reabrir')
  reabrir(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ReabrirDto, @UsuarioAtual() u: UsuarioJwt) {
    return this.exec.reabrir(id, dto.motivo, u);
  }

  @Get('pdf')
  async gerarPdf(@Param('id', ParseUUIDPipe) id: string, @UsuarioAtual() u: UsuarioJwt, @Res({ passthrough: true }) res: Response) {
    const pdf = await this.pdfDaOs(id, u);
    res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="${pdf.numero}.pdf"` });
    return new StreamableFile(pdf.buffer);
  }

  /** Também usado por outros módulos (WhatsApp, portal). */
  async pdfDaOs(id: string, u: UsuarioJwt | null, where = {}) {
    const os = await this.prisma.os.findFirst({
      where: { id, ...(u ? escopoOs(u) : {}), ...where },
      include: {
        chamado: { include: { cliente: true, local: true, equipamento: true } },
        tecnico: { select: { usuario: { select: { nome: true } } } },
        itensServico: true,
        itensPeca: true,
        fotos: { orderBy: { criadoEm: 'asc' } },
      },
    });
    if (!os) throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'OS não encontrada.');
    const dataUri = async (chave: string, tipo: string) => `data:${tipo};base64,${(await paraBuffer(await this.storage.ler(chave))).toString('base64')}`;
    const fotos = await Promise.all(os.fotos.map(async (f) => ({ tipo: f.tipo, dataUri: await dataUri(f.chave, f.contentType) })));
    const assinatura = os.assinaturaUrl ? await dataUri(os.assinaturaUrl, 'image/png') : null;
    const itens = [
      ...os.itensServico.map((i) => ({ ...i, tipo: 'servico' as const })),
      ...os.itensPeca.map((i) => ({ ...i, tipo: 'peca' as const })),
    ];
    const emp = await this.prisma.empresaConfig.findUniqueOrThrow({ where: { id: 1 } });
    const html = osHtml({ ...os, itens }, await this.exec.checklist(id), fotos, assinatura, emp);
    return { numero: os.numero, buffer: await this.pdf.gerar(html) };
  }
}
