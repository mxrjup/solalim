import { checkEnv } from './seed';
import {
  NATIONAL_ADMIN,
  NETWORKS,
  OPEN_REGIONS,
  REGIONAL_ADMINS,
  referentEmail,
} from './seed-data';
import { normalizeEmail } from '../auth/password';

describe('seed data (R19)', () => {
  const referents = NETWORKS.flatMap((x) => (x.referent ? [x.referent] : []));
  const emails = [
    NATIONAL_ADMIN.email,
    ...REGIONAL_ADMINS.map((a) => a.email),
    ...referents.map(referentEmail),
  ];

  it('has 25 networks, 20 referents, 1 national and 3 regional admins', () => {
    expect(NETWORKS).toHaveLength(25);
    expect(referents).toHaveLength(20);
    expect(REGIONAL_ADMINS).toHaveLength(OPEN_REGIONS.length);
  });

  it('has no duplicate network name, commune, or address, and every address is already normalized', () => {
    expect(new Set(NETWORKS.map((x) => x.name)).size).toBe(25);
    expect(new Set(NETWORKS.map((x) => x.commune)).size).toBe(25);
    expect(new Set(emails).size).toBe(emails.length);
    for (const e of emails) expect(normalizeEmail(e)).toBe(e);
  });
});

describe('checkEnv', () => {
  it('refuses any NODE_ENV but development or test, and a short password', () => {
    expect(() =>
      checkEnv({ NODE_ENV: 'production', SEED_PASSWORD: 'x'.repeat(16) }),
    ).toThrow('NODE_ENV');
    expect(() => checkEnv({ SEED_PASSWORD: 'x'.repeat(16) })).toThrow(
      'NODE_ENV',
    );
    expect(() =>
      checkEnv({ NODE_ENV: 'development', SEED_PASSWORD: 'short' }),
    ).toThrow('SEED_PASSWORD');
    expect(
      checkEnv({ NODE_ENV: 'development', SEED_PASSWORD: 'x'.repeat(16) }),
    ).toBe('x'.repeat(16));
  });
});
