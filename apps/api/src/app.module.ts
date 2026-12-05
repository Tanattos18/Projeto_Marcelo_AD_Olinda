import { INestApplication, Module, ValidationPipe } from '@nestjs/common';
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
import { ClientesModule } from './clientes/clientes.controller';
import { CatalogoModule } from './catalogo/catalogo.controller';
import { TecnicosModule } from './tecnicos/tecnicos.controller';
import { StorageModule } from './storage/storage.service';
import { ComentariosModule } from './comentarios/comentarios.service';
import { ChamadosModule } from './chamados/chamados.controller';
import { PdfModule } from './pdf/pdf.service';
import { OrcamentosModule } from './orcamentos/orcamentos.controller';
import { OsModule } from './os/os.controller';
import { FinanceiroModule } from './financeiro/financeiro.controller';
import { NfseModule } from './nfse/nfse.controller';
import { DocumentosModule } from './documentos/documentos.service';
import { WhatsAppModule } from './whatsapp/whatsapp.controller';
import { PortalModule } from './portal/portal.controller';
import { AppTecnicoModule } from './app-tecnico/app-tecnico.controller';
import { RelatoriosModule } from './relatorios/relatorios.controller';
import { LgpdModule } from './lgpd/lgpd.controller';
import { SaudeModule } from './saude/saude.controller';
import helmet from 'helmet';
import { JwtAuthGuard, RolesGuard } from './common/auth.guards';
import { erroValidacao } from './common/validacao';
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
    ClientesModule,
    CatalogoModule,
    TecnicosModule,
    StorageModule,
    ComentariosModule,
    ChamadosModule,
    PdfModule,
    OrcamentosModule,
    OsModule,
    FinanceiroModule,
    NfseModule,
    DocumentosModule,
    WhatsAppModule,
    PortalModule,
    AppTecnicoModule,
    RelatoriosModule,
    LgpdModule,
    SaudeModule,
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
  // Cabeçalhos de segurança; CSP desligada porque a API só serve JSON/arquivos (e o Swagger usa scripts inline).
  app.use(helmet({ contentSecurityPolicy: false, crossOriginResourcePolicy: { policy: 'same-site' } }));
  app.use(requestContextMiddleware);
  app.setGlobalPrefix('v1');
  app.useGlobalFilters(new HttpExceptionFilter());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      exceptionFactory: erroValidacao,
    }),
  );
}
