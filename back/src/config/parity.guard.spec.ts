import { Controller, Get, INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { Parity } from './parity.guard';

@Controller('demo')
class DemoController {
  @Get('mvp')
  mvp() {
    return 'mvp';
  }

  @Parity()
  @Get('parity')
  parity() {
    return 'parity';
  }
}

async function start(
  flag: boolean | undefined,
): Promise<INestApplication<App>> {
  const module = await Test.createTestingModule({
    controllers: [DemoController],
    providers: [{ provide: ConfigService, useValue: { get: () => flag } }],
  }).compile();
  const app = module.createNestApplication<INestApplication<App>>();
  await app.init();
  return app;
}

describe('Parity', () => {
  it.each([false, undefined])(
    'hides a parity route like an unknown one when the flag is %s',
    async (flag) => {
      const app = await start(flag);
      const http = request(app.getHttpServer());
      const unknown = await http.get('/demo/nothing').expect(404);
      const hidden = await http.get('/demo/parity').expect(404);
      expect(hidden.body).toEqual({
        ...unknown.body,
        message: 'Cannot GET /demo/parity',
      });
      await http.get('/demo/mvp').expect(200, 'mvp');
      await app.close();
    },
  );

  it('serves a parity route when the flag is on', async () => {
    const app = await start(true);
    await request(app.getHttpServer())
      .get('/demo/parity')
      .expect(200, 'parity');
    await app.close();
  });
});
