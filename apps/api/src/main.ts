import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Logger } from 'nestjs-pino';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { AppModule, configurarApp } from './app.module';

try {
  process.loadEnvFile();
} catch {
  // sem .env: usa as variáveis do ambiente (produção)
}

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  app.useLogger(app.get(Logger));
  configurarApp(app);

  const doc = SwaggerModule.createDocument(
    app,
    new DocumentBuilder().setTitle('Sistema de Refrigeração API').setVersion('1').addBearerAuth().build(),
  );
  SwaggerModule.setup('docs', app, doc);
  if (process.env.NODE_ENV !== 'production') {
    // Mantém /docs/api/openapi.json do repositório em dia a cada subida em dev.
    const dir = join(__dirname, '..', '..', '..', 'docs', 'api');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'openapi.json'), JSON.stringify(doc, null, 2));
  }

  await app.listen(process.env.PORT ?? 3333);
}
bootstrap();
