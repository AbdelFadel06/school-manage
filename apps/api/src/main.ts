import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import { ConfigService } from '@nestjs/config';
import { AppModule } from './app.module.js';
import { requestContextMiddleware } from './audit/request-context.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  // Derrière un proxy (Vite en développement, reverse proxy en production) : IP réelle du client.
  app.set('trust proxy', process.env.TRUST_PROXY ?? 'loopback');
  app.setGlobalPrefix('api');
  // Pas de CORS : la PWA appelle l'API sur la même origine (/api), ce qui permet le cookie SameSite=Strict.
  // Logo et photos envoyés en base64 (file de synchronisation : plusieurs photos par envoi).
  app.useBodyParser('json', { limit: '2mb' });
  app.use(cookieParser());
  app.use(requestContextMiddleware); // IP et appareil pour le journal d'audit
  app.enableShutdownHooks();

  const port = app.get(ConfigService).get<number>('PORT') ?? 3000;
  await app.listen(port);
}

void bootstrap();
