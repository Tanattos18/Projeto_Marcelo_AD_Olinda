// Carregado antes de tudo (primeiro import do main): variáveis de ambiente e Sentry.
import * as Sentry from '@sentry/nestjs';

try {
  process.loadEnvFile();
} catch {
  // sem .env: usa as variáveis do ambiente (produção)
}

// Sentry só liga com SENTRY_DSN. Por padrão o SDK não envia dados pessoais (IP, cookies) — manter assim (LGPD).
if (process.env.SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.NODE_ENV ?? 'development',
    tracesSampleRate: 0.1,
  });
}
