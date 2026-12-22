// npm run import-communes (after npm run build). Loads the communes of France into the
// Commune table. Safe to run again. Reads the POSTGRES_* variables like prisma.config.ts.
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../generated/prisma/client';
import { databaseUrl } from '../config/database-url';
import {
  EtalabCommune,
  fetchCentres,
  placeNetworks,
  toRows,
  upsertCommunes,
} from './communes';

async function main(): Promise<void> {
  // The root .env is optional: docker compose and the CI pass the variables directly.
  const envFile = resolve(__dirname, '../../../../.env');
  if (existsSync(envFile)) process.loadEnvFile(envFile);

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: databaseUrl(process.env) }),
  });
  try {
    const regions = await prisma.region.findMany();
    if (regions.length === 0) {
      throw new Error(
        "Aucune région : lancer d'abord les migrations (prisma migrate deploy).",
      );
    }
    const regionIds = new Map(regions.map((r) => [r.code, r.id]));
    const file =
      require.resolve('@etalab/decoupage-administratif/data/communes.json');
    const communes = JSON.parse(readFileSync(file, 'utf8')) as EtalabCommune[];
    const rows = toRows(communes, regionIds, await fetchCentres());
    await upsertCommunes(prisma, rows);
    const placed = await placeNetworks(prisma);
    const withPosition = rows.filter((r) => r.latitude !== null).length;
    console.log(
      `${rows.length} communes chargées, ${rows.length - withPosition} sans position.`,
    );
    console.log(
      `${placed} réseaux sans position placés au centre de leur commune.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e: unknown) => {
  console.error(e);
  process.exitCode = 1;
});
