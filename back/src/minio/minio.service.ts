import { randomUUID } from 'node:crypto';
import { mkdir, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Client } from 'minio';
import { Env } from '../config/env';
import { detectImageType } from './image-type';

@Injectable()
export class MinioService implements OnModuleInit {
  private readonly client: Client;
  private readonly bucket: string;
  private readonly baseUrl: string;
  /** Set only by npm run e2e:local: images go to this folder instead of MinIO. */
  private readonly fakeDir?: string;

  constructor(config: ConfigService<Env, true>) {
    const get = <K extends keyof Env>(key: K) =>
      config.get(key, { infer: true });
    this.client = new Client({
      endPoint: get('MINIO_HOST'),
      port: get('MINIO_PORT_S3'),
      useSSL: get('MINIO_USE_SSL'),
      accessKey: get('MINIO_ROOT_USER'),
      secretKey: get('MINIO_ROOT_PASSWORD'),
    });
    this.fakeDir = get('E2E_FAKE_STORAGE_DIR');
    this.bucket = get('MINIO_BUCKET');
    this.baseUrl = get('MINIO_PUBLIC_URL').replace(/\/+$/, '');
  }

  /** Creates the bucket and makes its objects publicly readable. Fails startup on error. */
  async onModuleInit(): Promise<void> {
    if (this.fakeDir)
      return void (await mkdir(this.path(''), { recursive: true }));
    if (!(await this.client.bucketExists(this.bucket))) {
      await this.client.makeBucket(this.bucket);
    }
    await this.client.setBucketPolicy(
      this.bucket,
      JSON.stringify({
        Version: '2012-10-17',
        Statement: [
          {
            Effect: 'Allow',
            Principal: '*',
            Action: ['s3:GetObject'],
            Resource: [`arn:aws:s3:::${this.bucket}/*`],
          },
        ],
      }),
    );
  }

  /** Stores an image under a random key and returns that key. */
  async uploadImage(file: Express.Multer.File): Promise<string> {
    const type = detectImageType(file.buffer);
    if (!type) throw new Error('Not a supported image');
    const key = `${randomUUID()}.${type.extension}`;
    if (this.fakeDir) {
      await mkdir(this.path(''), { recursive: true });
      await writeFile(this.path(key), file.buffer);
      return key;
    }
    await this.client.putObject(this.bucket, key, file.buffer, file.size, {
      'Content-Type': type.mimeType,
    });
    return key;
  }

  /** True when the storage answers and the bucket exists (health check). */
  isReady(): Promise<boolean> {
    if (this.fakeDir) return Promise.resolve(true);
    return this.client.bucketExists(this.bucket);
  }

  async remove(key: string): Promise<void> {
    if (this.fakeDir) return rm(this.path(key), { force: true });
    await this.client.removeObject(this.bucket, key);
  }

  /** Every object of the bucket with its date (used by the purge of orphan images). */
  async list(): Promise<{ key: string; lastModified: Date }[]> {
    if (this.fakeDir) {
      const names = await readdir(this.path('')).catch(() => []);
      return Promise.all(
        names.map(async (key) => ({
          key,
          lastModified: (await stat(this.path(key))).mtime,
        })),
      );
    }
    const found: { key: string; lastModified: Date }[] = [];
    const stream: AsyncIterable<{ name?: string; lastModified?: Date }> =
      this.client.listObjectsV2(this.bucket, '', true);
    for await (const item of stream) {
      if (item.name && item.lastModified)
        found.push({ key: item.name, lastModified: item.lastModified });
    }
    return found;
  }

  publicUrl(key: string): string {
    // Keys migrated from imageUrl can hold spaces, '#' or '?'.
    return `${this.baseUrl}/${this.bucket}/${encodeURIComponent(key)}`;
  }

  private path(key: string): string {
    return join(this.fakeDir ?? '', this.bucket, key);
  }
}
