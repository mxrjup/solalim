import 'reflect-metadata';
import { validateEnv } from './env';

const valid = {
  NODE_ENV: 'test',
  BACK_PORT: '3001',
  POSTGRES_HOST: 'localhost',
  POSTGRES_PORT: '5432',
  POSTGRES_USER: 'user',
  POSTGRES_PASSWORD: 'password',
  POSTGRES_NAME: 'solalim',
  MINIO_HOST: 'localhost',
  MINIO_PORT_S3: '9000',
  MINIO_USE_SSL: 'false',
  MINIO_ROOT_USER: 'minio',
  MINIO_ROOT_PASSWORD: 'minio-password',
  MINIO_BUCKET: 'network',
  MINIO_PUBLIC_URL: '/image',
};

describe('validateEnv', () => {
  it('converts numbers and the SSL flag', () => {
    const env = validateEnv(valid);
    expect(env.BACK_PORT).toBe(3001);
    expect(env.MINIO_USE_SSL).toBe(false);
    expect(validateEnv({ ...valid, MINIO_USE_SSL: 'true' }).MINIO_USE_SSL).toBe(
      true,
    );
  });

  it('turns the parity flag off when missing and reads "true"', () => {
    expect(validateEnv(valid).FEATURE_PARITE).toBe(false);
    expect(
      validateEnv({ ...valid, FEATURE_PARITE: 'true' }).FEATURE_PARITE,
    ).toBe(true);
    expect(() => validateEnv({ ...valid, FEATURE_PARITE: 'yes' })).toThrow(
      /FEATURE_PARITE/,
    );
  });

  it('fails when a variable is missing', () => {
    const missing: Record<string, string> = { ...valid };
    delete missing.MINIO_BUCKET;
    expect(() => validateEnv(missing)).toThrow(/MINIO_BUCKET/);
  });

  it('fails when the SSL flag is not "true" or "false"', () => {
    expect(() => validateEnv({ ...valid, MINIO_USE_SSL: 'TRUE' })).toThrow(
      /MINIO_USE_SSL/,
    );
  });
});
