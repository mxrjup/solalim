import {
  Controller,
  Get,
  HttpCode,
  INestApplication,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { SkipThrottle, ThrottlerModule } from '@nestjs/throttler';
import request from 'supertest';
import { App } from 'supertest/types';
import { setupApp } from '../app.setup';
import { AuthModule } from './auth.module';
import { LoginThrottlerGuard, THROTTLE_OPTIONS } from './login-throttler.guard';
import { Public } from './public.decorator';
import {
  PUBLIC_READ_LIMIT,
  PublicThrottlerGuard,
} from './public-throttler.guard';

@Controller('probe')
class ProbeController {
  @Get('private')
  closed() {
    return 'ok';
  }

  @Get('other')
  @Public()
  other() {
    return 'ok';
  }

  @Get('item/:id')
  @Public()
  item(@Param('id') id: string) {
    return id;
  }

  @Post('login')
  @Public()
  @HttpCode(200)
  @UseGuards(LoginThrottlerGuard)
  @SkipThrottle({ account: true })
  login() {
    return 'ok';
  }
}

/** #386: a limit per address on the public reads, and nothing else changes. */
describe('Public read limit (HTTP)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [ThrottlerModule.forRoot(THROTTLE_OPTIONS)],
      controllers: [ProbeController],
      providers: [{ provide: APP_GUARD, useClass: PublicThrottlerGuard }],
    }).compile();
    app = module.createNestApplication();
    setupApp(app);
    await app.init();
    await app.listen(0);
  });
  afterAll(() => app.close());

  const get = (path: string, ip: string) =>
    request(app.getHttpServer()).get(path).set('X-Forwarded-For', ip);
  const statuses = async (path: string, ip: string, count: number) => {
    const seen: number[] = [];
    // By groups: hundreds of sockets at once are not needed to count.
    while (seen.length < count)
      seen.push(
        ...(await Promise.all(
          Array.from({ length: Math.min(50, count - seen.length) }, (_, i) =>
            get(path.replace('*', String(i)), ip).then((r) => r.status),
          ),
        )),
      );
    return seen;
  };

  it('answers 429 with Retry-After above the limit, whatever the id, and for that address only', async () => {
    const seen = await statuses('/probe/item/*', '1.1.1.1', PUBLIC_READ_LIMIT);
    expect(new Set(seen)).toEqual(new Set([200]));

    const refused = await get('/probe/item/999', '1.1.1.1').expect(429);
    expect(Number(refused.headers['retry-after'])).toBeGreaterThan(0);
    expect(refused.body).toEqual({
      statusCode: 429,
      error: 'Too Many Requests',
      message: 'Too Many Requests',
    });
    await get('/probe/item/1', '2.2.2.2').expect(200);
    // Each route has its own counter.
    await get('/probe/other', '1.1.1.1').expect(200);
  });

  it('is a global guard of the application, before the session is read', () => {
    const guards = (
      Reflect.getMetadata('providers', AuthModule) as {
        provide?: unknown;
        useClass?: unknown;
      }[]
    ).filter((p) => p.provide === APP_GUARD);
    expect(guards[0].useClass).toBe(PublicThrottlerGuard);
  });

  it('does not count a route with a session', async () => {
    const seen = await statuses(
      '/probe/private',
      '3.3.3.3',
      PUBLIC_READ_LIMIT + 5,
    );
    expect(new Set(seen)).toEqual(new Set([200]));
  });

  it('leaves the login limit as it is: 5 tries, then 429', async () => {
    const seen: number[] = [];
    for (let i = 0; i < 6; i++)
      seen.push(
        (
          await request(app.getHttpServer())
            .post('/probe/login')
            .set('X-Forwarded-For', '4.4.4.4')
            .send({ email: 'a@example.org' })
        ).status,
      );
    expect(seen).toEqual([200, 200, 200, 200, 200, 429]);
  });
});
