import { randomUUID } from 'node:crypto';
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
    this.bucket = get('MINIO_BUCKET');
    this.baseUrl = get('MINIO_PUBLIC_URL').replace(/\/+$/, '');
  }

  /** Creates the bucket and makes its objects publicly readable. Fails startup on error. */
  async onModuleInit(): Promise<void> {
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
    await this.client.putObject(this.bucket, key, file.buffer, file.size, {
      'Content-Type': type.mimeType,
    });
    return key;
  }

  /** True when the storage answers and the bucket exists (health check). */
  isReady(): Promise<boolean> {
    return this.client.bucketExists(this.bucket);
  }

  async remove(key: string): Promise<void> {
    await this.client.removeObject(this.bucket, key);
  }

  publicUrl(key: string): string {
    // Keys migrated from imageUrl can hold spaces, '#' or '?'.
    return `${this.baseUrl}/${this.bucket}/${encodeURIComponent(key)}`;
  }
}
