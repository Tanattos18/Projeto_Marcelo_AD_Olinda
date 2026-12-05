import { HttpException, HttpStatus } from '@nestjs/common';

/** Erro de negócio no formato { code, message, details }. */
export class AppError extends HttpException {
  constructor(status: HttpStatus, code: string, message: string, details?: unknown) {
    super({ code, message, details }, status);
  }
}
