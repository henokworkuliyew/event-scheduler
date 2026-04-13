import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    logger: ['log', 'warn', 'error'],
  });
  const config = app.get(ConfigService);

  app.enableShutdownHooks();

  app.use(helmet());
  app.use(cookieParser());

  app.useGlobalFilters(new HttpExceptionFilter());

  app.enableCors({
    origin: (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
      if (!origin) return callback(null, true);
      const allowed = new Set(
        (config.get<string>('APP_FRONTEND_ORIGIN') ?? '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      );
      if (allowed.size === 0) return callback(new Error('CORS not configured'), false);
      return allowed.has(origin)
        ? callback(null, true)
        : callback(new Error('Not allowed by CORS'), false);
    },
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Event Scheduler API')
    .setDescription(
      ['Authentication uses HTTP-only cookies:', '- access_token (15m)', '- refresh_token (30d, rotated)'].join(
        '\n',
      ),
    )
    .setVersion('1.0.0')
    .addCookieAuth('access_token', {
      type: 'apiKey',
      in: 'cookie',
      name: 'access_token',
    })
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('docs', app, document, {
    swaggerOptions: { persistAuthorization: true },
  });

  const port = Number(config.get<number>('APP_PORT') ?? 3000);
  await app.listen(port);
  console.log(`Server is running on port ${port}`);
}

void bootstrap();

