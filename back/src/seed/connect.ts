import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../generated/prisma/client';
import { databaseUrl } from '../config/database-url';

/** Prisma client for the command line scripts (seed, create-admin). The root .env is optional, like import-communes. */
export function connect(): PrismaClient {
  const envFile = resolve(__dirname, '../../../../.env');
  if (existsSync(envFile)) process.loadEnvFile(envFile);
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString: databaseUrl(process.env) }),
  });
}
