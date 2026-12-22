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
  APP_ORIGIN: 'http://localhost',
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

  it('accepts an empty or long enough SEED_PASSWORD, and refuses it in production', () => {
    expect(
      validateEnv({ ...valid, SEED_PASSWORD: '' }).SEED_PASSWORD,
    ).toBeUndefined();
    expect(
      validateEnv({ ...valid, SEED_PASSWORD: 'x'.repeat(12) }).SEED_PASSWORD,
    ).toBe('x'.repeat(12));
    expect(() => validateEnv({ ...valid, SEED_PASSWORD: 'short' })).toThrow(
      /SEED_PASSWORD/,
    );
    expect(() =>
      validateEnv({
        ...valid,
        NODE_ENV: 'production',
        SEED_PASSWORD: 'x'.repeat(12),
      }),
    ).toThrow(/SEED_PASSWORD/);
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

  it('accepts a fake storage folder, and refuses it in production', () => {
    expect(
      validateEnv({ ...valid, E2E_FAKE_STORAGE_DIR: '/tmp/images' })
        .E2E_FAKE_STORAGE_DIR,
    ).toBe('/tmp/images');
    expect(
      validateEnv({ ...valid, E2E_FAKE_STORAGE_DIR: '' }).E2E_FAKE_STORAGE_DIR,
    ).toBeUndefined();
    expect(() =>
      validateEnv({
        ...valid,
        NODE_ENV: 'production',
        E2E_FAKE_STORAGE_DIR: '/tmp/images',
      }),
    ).toThrow(/E2E_FAKE_STORAGE_DIR/);
  });

  it('checks APP_ORIGIN and the secure cookie flag', () => {
    expect(() => validateEnv({ ...valid, APP_ORIGIN: 'http://a.fr/' })).toThrow(
      /APP_ORIGIN/,
    );
    expect(() => validateEnv({ ...valid, APP_ORIGIN: 'https://A.fr' })).toThrow(
      /APP_ORIGIN/,
    );
    expect(() => validateEnv({ ...valid, APP_ORIGIN: 'localhost' })).toThrow(
      /APP_ORIGIN/,
    );
    expect(
      validateEnv({ ...valid, APP_ORIGIN: 'https://a.fr:8443' }),
    ).toBeTruthy();
    expect(validateEnv(valid).COOKIE_SECURE).toBe(true);
    expect(
      validateEnv({ ...valid, NODE_ENV: 'development' }).COOKIE_SECURE,
    ).toBe(false);
    expect(() =>
      validateEnv({ ...valid, NODE_ENV: 'production', COOKIE_SECURE: 'false' }),
    ).toThrow(/COOKIE_SECURE/);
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

  it('keeps the e-mail optional, and asks for a sender once a server is set', () => {
    const env = validateEnv({ ...valid, SMTP_HOST: '', SMTP_PORT: '' });
    expect(env.SMTP_HOST).toBeUndefined();
    expect(env.SMTP_PORT).toBe(587);
    expect(env.MAIL_SUBJECT_PREFIX).toBe('[Circuits Courts Civam]');
    expect(() =>
      validateEnv({ ...valid, SMTP_HOST: 'smtp.example.org' }),
    ).toThrow(/SMTP_FROM/);
    const smtp = { ...valid, SMTP_HOST: 'smtp.example.org' };
    expect(() =>
      validateEnv({ ...smtp, SMTP_FROM: 'a@example.org\nBcc: b@example.org' }),
    ).toThrow(/one line/);
    expect(() =>
      validateEnv({ ...smtp, SMTP_FROM: 'a@example.org', SMTP_USER: 'u' }),
    ).toThrow(/go together/);
    expect(() => validateEnv({ ...valid, SMTP_PORT: 'abc' })).toThrow(
      /SMTP_PORT/,
    );
    const ok = validateEnv({
      ...valid,
      SMTP_HOST: 'smtp.example.org',
      SMTP_FROM: 'noreply@example.org',
      SMTP_PORT: '465',
      SMTP_SECURE: 'true',
    });
    expect([ok.SMTP_PORT, ok.SMTP_SECURE]).toEqual([465, true]);
  });
});
