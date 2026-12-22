import {
  Body,
  Controller,
  Get,
  INestApplication,
  Post,
  Query,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { IsOptional, IsString } from 'class-validator';
import request from 'supertest';
import { App } from 'supertest/types';
import { setupApp } from '../app.setup';

class TextDto {
  @IsOptional()
  @IsString()
  title?: string;
}

@Controller('probe')
class ProbeController {
  @Get()
  read(@Query('q') q?: string) {
    return { q };
  }

  @Post()
  write(@Body() body: TextDto) {
    return body;
  }
}

/** #387: a NUL character is a 400 for every body and query, in one place (app.setup.ts). */
describe('NUL character (HTTP, real pipes)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [ProbeController],
    }).compile();
    app = module.createNestApplication();
    setupApp(app);
    await app.init();
  });
  afterAll(() => app.close());

  const http = () => request(app.getHttpServer());

  it('answers 400 to a query with %00, and keeps a normal one', async () => {
    await http().get('/probe?q=a%00b').expect(400);
    await http().get('/probe?q=abc').expect(200, { q: 'abc' });
  });

  it('answers 400 to a JSON body with a NUL, at any depth', async () => {
    await http().post('/probe').send({ title: 'a\u0000b' }).expect(400);
    await http()
      .post('/probe')
      .send({ title: 'ok', x: ['a\u0000'] })
      .expect(400);
    await http().post('/probe').send({ 'k\u0000': 'ok' }).expect(400);
  });

  it('answers 400 to a form field with a NUL, and accepts a normal text', async () => {
    const res = await http()
      .post('/probe')
      .type('form')
      .send('title=a%00b')
      .expect(400);
    expect((res.body as { message: string[] }).message).toEqual([
      'a text must not contain the NUL character',
    ]);
    await http()
      .post('/probe')
      .send({ title: 'été' })
      .expect(201, { title: 'été' });
  });
});
