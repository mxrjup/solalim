// No imports: prisma.config.ts loads this file outside of Nest, also in the runtime image.
type DatabaseEnv = Partial<
  Record<
    | 'POSTGRES_USER'
    | 'POSTGRES_PASSWORD'
    | 'POSTGRES_HOST'
    | 'POSTGRES_PORT'
    | 'POSTGRES_NAME',
    string | number
  >
>;

export function databaseUrl(env: DatabaseEnv): string {
  const part = (value?: string | number) => encodeURIComponent(value ?? '');
  return `postgresql://${part(env.POSTGRES_USER)}:${part(env.POSTGRES_PASSWORD)}@${env.POSTGRES_HOST}:${env.POSTGRES_PORT}/${part(env.POSTGRES_NAME)}`;
}
