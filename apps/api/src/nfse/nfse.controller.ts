import { Body, Controller, Get, HttpStatus, Module, Param, ParseUUIDPipe, Post, Query, Res, StreamableFile } from '@nestjs/common';
import { IsEnum, IsNumber, IsOptional, IsString, IsUUID, Length, Matches, Min } from 'class-validator';
import { Prisma, StatusNfse } from '@prisma/client';
import type { Response } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { AppError } from '../common/app-error';
import { Roles, UsuarioAtual, UsuarioJwt } from '../common/auth.decorators';
import { ListagemQuery, paginar } from '../common/dtos';
import { FocusNfeProvider, NfseProvider, SimuladoNfseProvider } from './nfse.provider';
import { NfseService } from './nfse.service';

const EMISSORES = ['admin', 'gestor', 'financeiro'] as const;

class AvulsaDto {
  @IsUUID() clienteId: string;
  @IsString() @Length(5, 2000) discriminacao: string;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) valor: number;
  @Matches(/^\d{1,2}\.\d{2}$/, { message: 'código fiscal no formato 14.01' }) codigoFiscal: string;
}
class CancelarDto {
  @IsString() @Length(15, 255) motivo: string;
}
class NfseQuery extends ListagemQuery {
  @IsOptional() @IsEnum(StatusNfse) status?: StatusNfse;
  @IsOptional() @IsUUID() osId?: string;
  @IsOptional() @IsUUID() clienteId?: string;
}

@Roles(...EMISSORES, 'atendente')
@Controller()
export class NfseController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly nfse: NfseService,
    private readonly storage: StorageService,
  ) {}

  @Get('nfse')
  async listar(@Query() q: NfseQuery) {
    const termo = q.q?.trim();
    const where: Prisma.NfseWhereInput = {
      ...(q.status && { status: q.status }),
      ...(q.osId && { osId: q.osId }),
      ...(q.clienteId && { clienteId: q.clienteId }),
      ...(termo && { OR: [{ numero: { contains: termo } }, { cliente: { nome: { contains: termo, mode: 'insensitive' } } }] }),
    };
    const [itens, total] = await this.prisma.$transaction([
      this.prisma.nfse.findMany({
        where,
        include: { cliente: { select: { nome: true } }, os: { select: { id: true, numero: true } } },
        orderBy: { criadoEm: 'desc' },
        ...paginar(q),
      }),
      this.prisma.nfse.count({ where }),
    ]);
    return { itens, total };
  }

  @Roles(...EMISSORES)
  @Post('os/:id/nfse')
  emitirDaOs(@Param('id', ParseUUIDPipe) id: string, @UsuarioAtual() u: UsuarioJwt) {
    return this.nfse.emitirDaOs(id, u.sub);
  }

  @Roles(...EMISSORES)
  @Post('nfse')
  avulsa(@Body() dto: AvulsaDto, @UsuarioAtual() u: UsuarioJwt) {
    return this.nfse.emitirAvulsa(dto, u.sub);
  }

  @Roles(...EMISSORES)
  @Post('nfse/:id/atualizar')
  atualizar(@Param('id', ParseUUIDPipe) id: string) {
    return this.nfse.atualizar(id);
  }

  @Roles('admin', 'gestor')
  @Post('nfse/:id/cancelar')
  cancelar(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CancelarDto, @UsuarioAtual() u: UsuarioJwt) {
    return this.nfse.cancelar(id, dto.motivo, u.sub);
  }

  @Get('nfse/:id/xml')
  xml(@Param('id', ParseUUIDPipe) id: string, @Res({ passthrough: true }) res: Response) {
    return this.arquivo(id, 'xml', res);
  }

  @Get('nfse/:id/pdf')
  pdf(@Param('id', ParseUUIDPipe) id: string, @Res({ passthrough: true }) res: Response) {
    return this.arquivo(id, 'pdf', res);
  }

  private async arquivo(id: string, arquivo: 'xml' | 'pdf', res: Response) {
    const n = await this.prisma.nfse.findUniqueOrThrow({ where: { id } });
    const chave = arquivo === 'xml' ? n.xmlUrl : n.pdfUrl;
    if (!chave) throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', `NFS-e sem ${arquivo.toUpperCase()}.`);
    res.set({
      'Content-Type': arquivo === 'xml' ? 'application/xml' : 'application/pdf',
      'Content-Disposition': `inline; filename="nfse-${n.numero ?? n.id}.${arquivo}"`,
    });
    return new StreamableFile(await this.storage.ler(chave));
  }
}

@Module({
  controllers: [NfseController],
  providers: [
    NfseService,
    // NFSE_PROVIDER=focus usa a Focus NFe; qualquer outro valor (padrão) usa o emissor simulado.
    { provide: NfseProvider, useClass: process.env.NFSE_PROVIDER === 'focus' ? FocusNfeProvider : SimuladoNfseProvider },
  ],
  exports: [NfseService],
})
export class NfseModule {}
