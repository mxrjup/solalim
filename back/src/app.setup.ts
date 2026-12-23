import { INestApplication, ValidationPipe } from '@nestjs/common';
import type { Express } from 'express';
import { RejectNulPipe } from './common/reject-nul.pipe';

/** Settings shared by main.ts and the HTTP tests, so tests run the real pipeline. */
export function setupApp(app: INestApplication): void {
  // One hop: nginx. req.ip is then the visitor's IP, which the login limit counts (ADR 0005, section 4).
  (app.getHttpAdapter().getInstance() as Express).set('trust proxy', 1);
  app.useGlobalPipes(
    new RejectNulPipe(),
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
}
