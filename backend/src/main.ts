import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import helmet from 'helmet';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Keamanan Dasar 1: Security Headers menggunakan Helmet
  // Menambahkan header seperti X-Content-Type-Options, X-Frame-Options,
  // Strict-Transport-Security, Content-Security-Policy, dll.
  app.use(helmet());

  // CORS: Hanya mengizinkan origin frontend yang ditentukan
  app.enableCors({
    origin: process.env.FRONTEND_URL || 'http://localhost:5173',
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  });

  // Validasi dan sanitasi input secara global menggunakan DTO
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const port = process.env.PORT || 3000;
  await app.listen(port);
  console.log(`Backend NestJS berjalan di http://localhost:${port}`);
}
bootstrap();
