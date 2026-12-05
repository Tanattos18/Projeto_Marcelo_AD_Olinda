import { Global, HttpStatus, Injectable, Module } from '@nestjs/common';
import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { createReadStream, existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import type { Readable } from 'node:stream';
import { AppError } from '../common/app-error';

export const TIPOS_PERMITIDOS = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
export const TAMANHO_MAX = 10 * 1024 * 1024;

/**
 * Arquivos (fotos, anexos, PDFs, assinaturas).
 * STORAGE_DRIVER=s3 usa S3/MinIO (S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY, S3_SECRET_KEY);
 * padrão `local` grava em STORAGE_DIR (./storage) — usado em dev sem Docker.
 */
@Injectable()
export class StorageService {
  private readonly s3 =
    process.env.STORAGE_DRIVER === 's3'
      ? new S3Client({
          endpoint: process.env.S3_ENDPOINT,
          region: process.env.S3_REGION ?? 'us-east-1',
          forcePathStyle: true,
          credentials: { accessKeyId: process.env.S3_ACCESS_KEY ?? '', secretAccessKey: process.env.S3_SECRET_KEY ?? '' },
        })
      : null;
  private readonly bucket = process.env.S3_BUCKET ?? 'refrigeracao';
  private readonly dir = resolve(process.env.STORAGE_DIR ?? 'storage');

  /** Grava e devolve a chave. `pasta` organiza por entidade (ex.: chamados/<id>). */
  async salvar(pasta: string, conteudo: Buffer, contentType: string): Promise<string> {
    const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf', 'application/xml': 'xml' }[contentType] ?? 'bin';
    const chave = `${pasta}/${randomUUID()}.${ext}`;
    if (this.s3) {
      await this.s3.send(new PutObjectCommand({ Bucket: this.bucket, Key: chave, Body: conteudo, ContentType: contentType }));
    } else {
      const caminho = this.caminhoLocal(chave);
      await mkdir(dirname(caminho), { recursive: true });
      await writeFile(caminho, conteudo);
    }
    return chave;
  }

  async ler(chave: string): Promise<Readable> {
    if (this.s3) {
      const r = await this.s3.send(new GetObjectCommand({ Bucket: this.bucket, Key: chave }));
      return r.Body as Readable;
    }
    const caminho = this.caminhoLocal(chave);
    if (!existsSync(caminho)) throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Arquivo não encontrado.');
    return createReadStream(caminho);
  }

  /** Valida tipo e tamanho de um upload (multer). */
  validar(arquivo: Express.Multer.File, tipos = TIPOS_PERMITIDOS) {
    if (!tipos.includes(arquivo.mimetype)) {
      throw new AppError(HttpStatus.BAD_REQUEST, 'ARQUIVO_INVALIDO', `Tipo de arquivo não permitido: ${arquivo.originalname}`);
    }
    if (arquivo.size > TAMANHO_MAX) {
      throw new AppError(HttpStatus.BAD_REQUEST, 'ARQUIVO_GRANDE', `Arquivo maior que 10 MB: ${arquivo.originalname}`);
    }
  }

  private caminhoLocal(chave: string) {
    const caminho = resolve(join(this.dir, chave));
    // Impede "../" na chave de sair da pasta de armazenamento.
    if (!caminho.startsWith(this.dir)) throw new AppError(HttpStatus.BAD_REQUEST, 'CHAVE_INVALIDA', 'Chave inválida.');
    return caminho;
  }
}

@Global()
@Module({ providers: [StorageService], exports: [StorageService] })
export class StorageModule {}
