import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as Sentry from '@sentry/nestjs';
import type { Response } from 'express';
import type { ApiError } from '@refrigeracao/shared';

const CODIGO_POR_STATUS: Record<number, string> = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  429: 'TOO_MANY_REQUESTS',
};

/** Toda resposta de erro sai como { code, message, details }. */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('HttpExceptionFilter');

  catch(exception: unknown, host: ArgumentsHost) {
    const [status, body] = this.converter(exception);
    host.switchToHttp().getResponse<Response>().status(status).json(body);
  }

  private converter(e: unknown): [number, ApiError] {
    if (e instanceof HttpException) {
      const status = e.getStatus();
      const r = e.getResponse();
      if (typeof r === 'object' && r && 'code' in r) return [status, r as ApiError];
      const message = typeof r === 'string' ? r : ((r as { message?: string }).message ?? e.message);
      return [status, { code: CODIGO_POR_STATUS[status] ?? 'ERROR', message: String(message) }];
    }
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      return [HttpStatus.CONFLICT, { code: 'CONFLICT', message: 'Registro duplicado.', details: e.meta }];
    }
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2025') {
      return [HttpStatus.NOT_FOUND, { code: 'NOT_FOUND', message: 'Registro não encontrado.' }];
    }
    // Corrida que passou da checagem amigável e bateu no EXCLUDE do banco (RN-REF-003).
    if (e instanceof Error && e.message.includes('os_sem_conflito')) {
      return [HttpStatus.CONFLICT, { code: 'AGENDA_CONFLITO', message: 'O técnico já tem OS nesse horário.' }];
    }
    this.logger.error(e);
    Sentry.captureException(e);
    return [HttpStatus.INTERNAL_SERVER_ERROR, { code: 'INTERNAL', message: 'Erro interno.' }];
  }
}
