import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { png } from 'test/images';
import { setupApp } from '../app.setup';
import { IS_PUBLIC } from '../auth/public.decorator';
import { MAX_IMAGE_BYTES, NetworkController } from './network.controller';
import { NetworkService } from './network.service';

describe('NetworkController (HTTP)', () => {
  let app: INestApplication<App>;
  const service = {
    list: jest.fn().mockResolvedValue({ items: [], total: 0, pageSize: 10 }),
    map: jest.fn().mockResolvedValue([]),
    options: jest.fn().mockResolvedValue([]),
    get: jest.fn().mockResolvedValue({ id: 1 }),
    create: jest.fn().mockResolvedValue({ id: 1 }),
    update: jest.fn().mockResolvedValue({ id: 1 }),
    delete: jest.fn().mockResolvedValue(undefined),
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [NetworkController],
      providers: [{ provide: NetworkService, useValue: service }],
    }).compile();
    app = module.createNestApplication();
    setupApp(app);
    await app.init();
  });

  afterAll(() => app.close());
  beforeEach(() => jest.clearAllMocks());

  const http = () => request(app.getHttpServer());

  describe('GET', () => {
    it('lists a page', async () => {
      await http()
        .get('/network/page/2')
        .expect(200)
        .expect({ items: [], total: 0, pageSize: 10 });
      expect(service.list).toHaveBeenCalledWith(
        2,
        undefined,
        undefined,
        undefined,
        undefined,
      );
    });

    it('filters by region code and refuses another query', async () => {
      await http().get('/network/page/1?region=76').expect(200);
      expect(service.list).toHaveBeenCalledWith(
        1,
        undefined,
        '76',
        undefined,
        undefined,
      );
      await http().get('/network/page/1?region=abc').expect(400);
      await http().get('/network/page/1?other=1').expect(400);
    });

    it('passes the search words, trimmed, and refuses a text over 100 characters', async () => {
      await http().get('/network/page/1?q=%20h%C3%A9rault%20').expect(200);
      expect(service.list).toHaveBeenCalledWith(
        1,
        undefined,
        undefined,
        'hérault',
        undefined,
      );
      await http()
        .get(`/network/page/1?q=${'a'.repeat(101)}`)
        .expect(400);
    });

    it('passes scope=manage and refuses another scope', async () => {
      await http().get('/network/page/1?scope=manage').expect(200);
      expect(service.list).toHaveBeenLastCalledWith(
        1,
        undefined,
        undefined,
        undefined,
        'manage',
      );
      await http().get('/network/page/1?scope=all').expect(400);
    });

    it('rejects page 0 and a non numeric page', async () => {
      await http().get('/network/page/0').expect(400);
      await http().get('/network/page/abc').expect(400);
      await http().get('/network/page/214748365').expect(400);
      expect(service.list).not.toHaveBeenCalled();
    });

    it('serves the network options before the id route, with a valid query', async () => {
      await http().get('/network/options?q=%20Pan%20&limit=5').expect(200);
      expect(service.options).toHaveBeenCalledWith(undefined, 'Pan', 5);
      expect(service.get).not.toHaveBeenCalled();
      // Not public: the global session guard closes it to visitors.
      const handler = Object.getOwnPropertyDescriptor(
        NetworkController.prototype,
        'options',
      )?.value as object;
      expect(Reflect.getMetadata(IS_PUBLIC, handler)).toBeUndefined();
      await http().get('/network/options?limit=0').expect(400);
      await http().get('/network/options?limit=51').expect(400);
      await http()
        .get(`/network/options?q=${'a'.repeat(101)}`)
        .expect(400);
    });

    it('serves the map before the id route', async () => {
      await http().get('/network/map').expect(200).expect([]);
      expect(service.map).toHaveBeenCalledTimes(1);
      expect(service.get).not.toHaveBeenCalled();
      // This module has no session guard: check the mark that opens the route to visitors.
      const handler = Object.getOwnPropertyDescriptor(
        NetworkController.prototype,
        'map',
      )?.value as object;
      expect(Reflect.getMetadata(IS_PUBLIC, handler)).toBe(true);
    });

    it('gets one network by numeric id', async () => {
      await http().get('/network/7').expect(200);
      expect(service.get).toHaveBeenCalledWith(7, undefined);
      await http().get('/network/abc').expect(400);
      await http().get('/network/0').expect(400);
      await http().get('/network/1.5').expect(400);
      await http().get('/network/2147483648').expect(400);
    });
  });

  describe('POST', () => {
    it('creates a network with a trimmed name and an image', async () => {
      await http()
        .post('/network')
        .field('name', '  Réseau  ')
        .field('location', 'Montpellier')
        .attach('file', png, 'logo.png')
        .expect(201);

      const [, dto, file] = service.create.mock.calls[0] as [
        unknown,
        Record<string, unknown>,
        Express.Multer.File,
      ];
      expect(dto).toEqual({ name: 'Réseau', location: 'Montpellier' });
      expect(file.buffer).toEqual(png);
    });

    it('rejects a missing, blank or too long name', async () => {
      for (const name of [undefined, '   ', 'x'.repeat(101)]) {
        const req = http().post('/network').attach('file', png, 'logo.png');
        if (name !== undefined) void req.field('name', name);
        await req.expect(400);
      }
      expect(service.create).not.toHaveBeenCalled();
    });

    it('rejects unknown fields', async () => {
      await http()
        .post('/network')
        .field('name', 'Réseau')
        .field('imageKey', 'someone-else.png')
        .attach('file', png, 'logo.png')
        .expect(400);
      expect(service.create).not.toHaveBeenCalled();
    });

    it('requires an image', async () => {
      await http().post('/network').field('name', 'Réseau').expect(400);
      expect(service.create).not.toHaveBeenCalled();
    });

    it('rejects a file that is not an image, whatever its name', async () => {
      await http()
        .post('/network')
        .field('name', 'Réseau')
        .attach('file', Buffer.from('<html><script>'), {
          filename: 'logo.png',
          contentType: 'image/png',
        })
        .expect(400);
      expect(service.create).not.toHaveBeenCalled();
    });

    it('rejects an image over the size limit with 413', async () => {
      const big = Buffer.concat([png, Buffer.alloc(MAX_IMAGE_BYTES)]);
      await http()
        .post('/network')
        .field('name', 'Réseau')
        .attach('file', big, 'logo.png')
        .expect(413);
      expect(service.create).not.toHaveBeenCalled();
    });
  });

  describe('PUT', () => {
    it('updates without a new image', async () => {
      await http().put('/network/3').field('name', 'Réseau').expect(200);
      expect(service.update).toHaveBeenCalledWith(
        undefined,
        3,
        { name: 'Réseau' },
        undefined,
      );
    });

    it('cleans the description (ADR 0008) and counts its length after the cleaning', async () => {
      await http()
        .put('/network/3')
        .field('name', 'Réseau')
        .field('description', '<h2>Titre</h2><script>x</script><p>Texte</p>')
        .expect(200);
      expect(service.update).toHaveBeenCalledWith(
        undefined,
        3,
        { name: 'Réseau', description: '<h2>Titre</h2><p>Texte</p>' },
        undefined,
      );

      service.update.mockClear();
      // 2 001 characters before the cleaning are fine for a rich text, 20 001 after it are not.
      await http()
        .put('/network/3')
        .field('name', 'Réseau')
        .field('description', `<p>${'x'.repeat(2_001)}</p>`)
        .expect(200);
      await http()
        .put('/network/3')
        .field('name', 'Réseau')
        .field('description', `<p>${'x'.repeat(20_001)}</p>`)
        .expect(400);
      expect(service.update).toHaveBeenCalledTimes(1);
    });

    it('turns the multipart text of the new fields into typed values', async () => {
      await http()
        .put('/network/3')
        .field('name', 'Réseau')
        .field('communeCode', '2A004')
        .field('latitude', '41.9')
        .field('longitude', '8.7')
        .field('visible', 'false')
        .field('active', 'true')
        .expect(200);
      expect(service.update).toHaveBeenCalledWith(
        undefined,
        3,
        {
          name: 'Réseau',
          communeCode: '2A004',
          latitude: 41.9,
          longitude: 8.7,
          visible: false,
          active: true,
        },
        undefined,
      );
    });

    it.each([
      ['communeCode', '3417'],
      ['communeCode', '2C004'],
      ['latitude', '91'],
      ['visible', 'yes'],
      ['shortDescription', 'x'.repeat(301)],
    ])('refuses %s = %s', async (field, value) => {
      await http()
        .put('/network/3')
        .field('name', 'Réseau')
        .field(field, value)
        .expect(400);
      expect(service.update).not.toHaveBeenCalled();
    });

    it('refuses a latitude without a longitude', async () => {
      await http()
        .put('/network/3')
        .field('name', 'Réseau')
        .field('latitude', '43.6')
        .expect(400);
      expect(service.update).not.toHaveBeenCalled();
    });

    it('validates the body and the image like POST', async () => {
      await http().put('/network/3').field('name', '').expect(400);
      await http()
        .put('/network/3')
        .field('name', 'Réseau')
        .attach('file', Buffer.from('nope'), 'logo.png')
        .expect(400);
      expect(service.update).not.toHaveBeenCalled();
    });
  });

  describe('DELETE', () => {
    it('deletes and answers 204', async () => {
      await http().delete('/network/3').expect(204);
      expect(service.delete).toHaveBeenCalledWith(undefined, 3);
    });
  });
});
