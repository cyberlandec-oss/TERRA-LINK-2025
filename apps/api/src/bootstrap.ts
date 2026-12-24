import 'reflect-metadata';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule, type OpenAPIObject } from '@nestjs/swagger';
import type { Kysely } from 'kysely';
import { AppModule } from './app.module';
import type { AppConfig } from './config';
import { corsOrigins } from './cors-origins';
import type { Database } from './db/schema';

export async function createApp(config: AppConfig, db: Kysely<Database>): Promise<INestApplication> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule.forRoot(config, db), {
    logger: ['error', 'warn', 'log'],
    // D-57: el cuerpo crudo queda en `req.rawBody` para verificar la firma HMAC de la provisión de demos tal como llegó.
    rawBody: true,
  });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  const webOrigins = corsOrigins(config.webOrigin);
  // A-11 fase 2 / D-56: los metadatos y los puntos OAuth públicos (registro, credenciales, revocación) también los llaman
  // clientes de navegador de los orígenes permitidos para el retorno (p. ej. claude.ai). Solo esas rutas, nunca `*`, sin cookies.
  const oauthOrigins = config.oauth.enabled ? [...webOrigins, ...config.oauth.allowedRedirectOrigins] : webOrigins;
  const esRutaOAuth = (url: string | undefined) => /^\/(\.well-known\/oauth-|oauth\/(register|token|revoke)(\?|$))/.test(url ?? '');
  app.enableCors((req: { url?: string }, cb: (err: Error | null, o: object) => void) => cb(null, {
    origin: esRutaOAuth(req.url) ? oauthOrigins : webOrigins, credentials: false, exposedHeaders: ['Content-Disposition', 'X-Content-SHA256'],
  }));
  app.useBodyParser('json', { limit: '1mb' });
  app.set('trust proxy', config.trustProxy);
  // Endurecimiento básico de cabeceras (QA de seguridad): sin huella del framework y sin que el navegador adivine tipos de contenido ni filtre el origen al seguir enlaces.
  app.getHttpAdapter().getInstance().disable('x-powered-by');
  app.use((_req: unknown, res: { setHeader(n: string, v: string): void }, next: () => void) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });
  return app;
}

export function buildOpenApi(app: INestApplication): OpenAPIObject {
  const doc = new DocumentBuilder()
    .setTitle('Terra Link API')
    .setVersion('0.1.0')
    .addBearerAuth()
    .build();
  return SwaggerModule.createDocument(app, doc);
}
