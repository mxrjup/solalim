import { Readable } from 'node:stream';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ConfigService } from '@nestjs/config';
import { Env } from '../config/env';
import { imageFile, jpeg } from 'test/images';
import { MinioService } from './minio.service';

const env: Record<string, unknown> = {
  MINIO_HOST: 'minio',
  MINIO_PORT_S3: 9000,
  MINIO_USE_SSL: false,
  MINIO_ROOT_USER: 'user',
  MINIO_ROOT_PASSWORD: 'password',
  MINIO_BUCKET: 'network',
  MINIO_PUBLIC_URL: '/image/',
};

type FakeClient = Record<
  | 'bucketExists'
  | 'makeBucket'
  | 'setBucketPolicy'
  | 'putObject'
  | 'listObjectsV2',
  jest.Mock
>;

function createService() {
  const config = { get: (key: string) => env[key] } as unknown as ConfigService<
    Env,
    true
  >;
  const service = new MinioService(config);
  const client = (service as unknown as { client: FakeClient }).client;
  return { service, client };
}

describe('MinioService', () => {
  it('creates the bucket when it is missing and makes it public', async () => {
    const { service, client } = createService();
    client.bucketExists.mockResolvedValue(false);

    await service.onModuleInit();

    expect(client.makeBucket).toHaveBeenCalledWith('network');
    const [bucket, policy] = client.setBucketPolicy.mock.calls[0] as [
      string,
      string,
    ];
    const parsed = JSON.parse(policy) as { Statement: { Action: string[] }[] };
    expect(bucket).toBe('network');
    expect(parsed.Statement[0].Action).toEqual(['s3:GetObject']);
  });

  it('keeps an existing bucket', async () => {
    const { service, client } = createService();
    client.bucketExists.mockResolvedValue(true);

    await service.onModuleInit();

    expect(client.makeBucket).not.toHaveBeenCalled();
  });

  it('uploads under a random key with the detected content type', async () => {
    const { service, client } = createService();

    const key = await service.uploadImage(imageFile(jpeg));

    expect(key).toMatch(/^[0-9a-f-]{36}\.jpg$/);
    expect(client.putObject).toHaveBeenCalledWith(
      'network',
      key,
      jpeg,
      jpeg.length,
      { 'Content-Type': 'image/jpeg' },
    );
  });

  it('refuses a file that is not an image', async () => {
    const { service, client } = createService();

    await expect(
      service.uploadImage(imageFile(Buffer.from('<html>'))),
    ).rejects.toThrow();
    expect(client.putObject).not.toHaveBeenCalled();
  });

  it('lists the objects of the bucket with their dates, and skips an entry without a name', async () => {
    const { service, client } = createService();
    const date = new Date('2026-12-01T10:00:00Z');
    client.listObjectsV2.mockReturnValue(
      Readable.from([
        { name: 'a b é.png', lastModified: date },
        { prefix: 'folder/' },
      ]),
    );

    expect(await service.list()).toEqual([
      { key: 'a b é.png', lastModified: date },
    ]);
    expect(client.listObjectsV2).toHaveBeenCalledWith('network', '', true);
  });

  it('lets the error of the listing out, so that the purge writes it in the logs', async () => {
    const { service, client } = createService();
    client.listObjectsV2.mockReturnValue(
      new Readable({
        read() {
          this.destroy(new Error('storage down'));
        },
      }),
    );

    await expect(service.list()).rejects.toThrow('storage down');
  });

  it('builds the public URL from the configured base', () => {
    const { service } = createService();
    expect(service.publicUrl('abc.png')).toBe('/image/network/abc.png');
    expect(service.publicUrl('1700_Réseau #3')).toBe(
      '/image/network/1700_R%C3%A9seau%20%233',
    );
  });

  describe('with a fake storage folder (end-to-end run without Docker)', () => {
    const dir = mkdtempSync(join(tmpdir(), 'fake-storage-'));
    afterAll(() => rmSync(dir, { recursive: true, force: true }));

    it('keeps images in the folder, never calls MinIO, and removes them', async () => {
      const config = {
        get: (key: string) => ({ ...env, E2E_FAKE_STORAGE_DIR: dir })[key],
      } as unknown as ConfigService<Env, true>;
      const service = new MinioService(config);
      const client = (service as unknown as { client: FakeClient }).client;
      jest.spyOn(client, 'putObject');

      await service.onModuleInit();
      const key = await service.uploadImage(imageFile(jpeg));
      const file = join(dir, 'network', key);

      expect(existsSync(file)).toBe(true);
      expect(readFileSync(file).equals(jpeg)).toBe(true);
      expect(await service.isReady()).toBe(true);
      expect(client.putObject).not.toHaveBeenCalled();
      const listed = await service.list();
      expect(listed.map((o) => o.key)).toEqual([key]);
      expect(listed[0].lastModified.getTime()).toBeLessThanOrEqual(Date.now());
      await service.remove(key);
      expect(existsSync(file)).toBe(false);
      expect(await service.list()).toEqual([]);
    });
  });
});
