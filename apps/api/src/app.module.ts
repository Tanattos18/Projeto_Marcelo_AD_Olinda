import { HttpStatus, INestApplication, Module, ValidationPipe } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { LoggerModule } from 'nestjs-pino';
import { PrismaModule } from './prisma/prisma.service';
import { AuditModule } from './audit/audit.service';
import { AuthModule } from './auth/auth.controller';
import { UsuariosModule } from './usuarios/usuarios.controller';
import { EmpresaConfigModule } from './empresa-config/empresa-config.controller';
import { PortalConvitesModule } from './portal-convites/portal-convites.controller';
import { JwtAuthGuard, RolesGuard } from './common/auth.guards';
import { AppError } from './common/app-error';
import { HttpExceptionFilter } from './common/http-exception.filter';
import { requestContextMiddleware } from './common/request-context';

const TESTE = process.env.NODE_ENV === 'test';

@Module({
  imports: [
    LoggerModule.forRoot({
      pinoHttp: {
        level: TESTE ? 'silent' : 'info',
        redact: ['req.headers.authorization', 'req.headers.cookie'],
      },
    }),
    ThrottlerModule.forRoot({ throttlers: [{ ttl: 60_000, limit: 300 }], skipIf: () => TESTE }),
    JwtModule.registerAsync({
      global: true,
      useFactory: () => {
        if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET não definido');
        return { secret: process.env.JWT_SECRET, signOptions: { expiresIn: '15m' } };
      },
    }),
    PrismaModule,
    AuditModule,
    AuthModule,
    UsuariosModule,
    EmpresaConfigModule,
    PortalConvitesModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}

/** Configuração comum ao servidor e aos testes e2e. */
export function configurarApp(app: INestApplication) {
  // Confia no X-Forwarded-For só do proxy informado (padrão: o BFF Next na mesma máquina), para o IP real ir ao audit_log.
  app.getHttpAdapter().getInstance().set('trust proxy', process.env.TRUST_PROXY ?? 'loopback');
  app.use(requestContextMiddleware);
  app.setGlobalPrefix('v1');
  app.useGlobalFilters(new HttpExceptionFilter());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      exceptionFactory: (erros) =>
        new AppError(
          HttpStatus.BAD_REQUEST,
          'VALIDATION_ERROR',
          'Dados inválidos.',
          erros.map((e) => ({ campo: e.property, erros: Object.values(e.constraints ?? {}) })),
        ),
    }),
  );
}
