import { Controller, Get, HttpStatus, Module } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { PrismaService } from '../prisma/prisma.service';
import { AppError } from '../common/app-error';
import { Public } from '../common/auth.decorators';

/** Health check para o monitoramento/orquestrador: API de pé e banco respondendo. */
@Controller('health')
export class SaudeController {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @SkipThrottle()
  @Get()
  async health() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      throw new AppError(HttpStatus.SERVICE_UNAVAILABLE, 'DB_INDISPONIVEL', 'Banco de dados indisponível.');
    }
    return { status: 'ok', horario: new Date() };
  }
}

@Module({ controllers: [SaudeController] })
export class SaudeModule {}
