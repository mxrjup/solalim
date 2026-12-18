import {
  Controller,
  Delete,
  Get,
  INestApplication,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AllowPasswordChange, ChecksRights, Public } from './public.decorator';
import { WriteRightsGuard } from './write-rights.guard';

@Controller('t')
class TestController {
  @Get('read') read() {}
  @Post('bare') bare() {}
  @Put('bare') putBare() {}
  @Patch('bare') patchBare() {}
  @Delete('bare') deleteBare() {}
  @Public() @Post('public') pub() {}
  @AllowPasswordChange() @Post('own') own() {}
  @ChecksRights() @Delete('checked') checked() {}
}

describe('WriteRightsGuard', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [TestController],
      providers: [{ provide: APP_GUARD, useClass: WriteRightsGuard }],
    }).compile();
    app = module.createNestApplication();
    await app.init();
  });
  afterAll(() => app.close());

  const http = () => request(app.getHttpServer());

  it('refuses every write method on a route that says nothing', async () => {
    for (const call of [
      http().post('/t/bare'),
      http().put('/t/bare'),
      http().patch('/t/bare'),
      http().delete('/t/bare'),
    ])
      await call.expect(403).expect((res) => {
        expect((res.body as { code: string }).code).toBe('FORBIDDEN');
      });
  });

  it('lets reads and marked write routes through', async () => {
    await http().get('/t/read').expect(200);
    await http().post('/t/public').expect(201);
    await http().post('/t/own').expect(201);
    await http().delete('/t/checked').expect(200);
  });
});
