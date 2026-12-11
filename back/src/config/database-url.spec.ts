import { databaseUrl } from './database-url';

describe('databaseUrl', () => {
  it('encodes credentials so special characters do not break the URL', () => {
    expect(
      databaseUrl({
        POSTGRES_USER: 'user',
        POSTGRES_PASSWORD: 'p@ss/word',
        POSTGRES_HOST: 'db',
        POSTGRES_PORT: 5432,
        POSTGRES_NAME: 'solalim',
      }),
    ).toBe('postgresql://user:p%40ss%2Fword@db:5432/solalim');
  });
});
