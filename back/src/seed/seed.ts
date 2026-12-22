// npm run seed (after npm run build, in development only). Loads the test data of seed-data.ts:
// open regions, admins, referents and 25 networks. Safe to run again: no duplicates.
// Each run also resets the test accounts (password, role) and the networks of the test data (texts, visible, active, commune).
import { Client } from 'minio';
import { PrismaClient } from '../../generated/prisma/client';
import { hashPassword, normalizeEmail } from '../auth/password';
import { connect } from './connect';
import {
  NATIONAL_ADMIN,
  NETWORKS,
  OPEN_REGIONS,
  REGIONAL_ADMINS,
  referentEmail,
} from './seed-data';

export const PLACEHOLDER_KEY = 'seed-placeholder.png';
// A 1 x 1 grey PNG: networks of the test data need an image key, the real photos come later.
const PLACEHOLDER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);

export function checkEnv(env: NodeJS.ProcessEnv): string {
  // Allow list: a missing or misspelled NODE_ENV ("prod", "Production") must not reach a real database.
  if (env.NODE_ENV !== 'development' && env.NODE_ENV !== 'test')
    throw new Error(
      'seed est permis seulement avec NODE_ENV=development ou test.',
    );
  const password = env.SEED_PASSWORD ?? '';
  if (password.length < 12 || password.length > 128)
    throw new Error('Définir SEED_PASSWORD (12 à 128 caractères).');
  return password;
}

/** Puts the placeholder image in the bucket. Without MinIO the seed goes on: the images stay broken. */
async function uploadPlaceholder(env: NodeJS.ProcessEnv): Promise<void> {
  try {
    const bucket = env.MINIO_BUCKET ?? '';
    const client = new Client({
      endPoint: env.MINIO_HOST ?? '',
      port: Number(env.MINIO_PORT_S3),
      useSSL: env.MINIO_USE_SSL === 'true',
      accessKey: env.MINIO_ROOT_USER ?? '',
      secretKey: env.MINIO_ROOT_PASSWORD ?? '',
    });
    if (!(await client.bucketExists(bucket))) await client.makeBucket(bucket);
    await client.putObject(
      bucket,
      PLACEHOLDER_KEY,
      PLACEHOLDER,
      PLACEHOLDER.length,
      {
        'Content-Type': 'image/png',
      },
    );
  } catch (e) {
    console.warn(`Image par défaut non envoyée à MinIO : ${String(e)}`);
  }
}

/** `beforeWrite` runs once the regions and communes are known to exist, before the first write. */
export async function seed(
  prisma: PrismaClient,
  password: string,
  beforeWrite: () => Promise<void> = () => Promise.resolve(),
): Promise<void> {
  const regions = await prisma.region.findMany({
    where: { code: { in: [...OPEN_REGIONS] } },
  });
  if (regions.length !== OPEN_REGIONS.length)
    throw new Error("Régions absentes : lancer d'abord prisma migrate deploy.");
  const codes = NETWORKS.map((x) => x.commune);
  const communes = await prisma.commune.findMany({
    where: { code: { in: codes } },
  });
  if (communes.length !== new Set(codes).size)
    throw new Error(
      "Communes absentes : lancer d'abord npm run import-communes.",
    );

  await beforeWrite();

  // One hash for every test account: scrypt is slow on purpose and the password is the same.
  const passwordHash = await hashPassword(password);
  const account = async (
    who: { email: string; firstName: string; lastName: string },
    globalRole: 'NATIONAL_ADMIN' | 'REGIONAL_ADMIN' | 'NONE',
  ) => {
    const data = {
      firstName: who.firstName,
      lastName: who.lastName,
      passwordHash,
      globalRole,
      active: true,
      mustChangePassword: false,
      temporaryPasswordExpiresAt: null,
    };
    const email = normalizeEmail(who.email);
    return prisma.user.upsert({
      where: { email },
      create: { email, ...data },
      update: data,
    });
  };

  await prisma.region.updateMany({
    where: { code: { in: [...OPEN_REGIONS] } },
    data: { open: true },
  });
  await account(NATIONAL_ADMIN, 'NATIONAL_ADMIN');
  for (const admin of REGIONAL_ADMINS) {
    const user = await account(admin, 'REGIONAL_ADMIN');
    const region = regions.find((r) => r.code === admin.region)!;
    await prisma.regionAdmin.upsert({
      where: { userId_regionId: { userId: user.id, regionId: region.id } },
      create: { userId: user.id, regionId: region.id },
      update: {},
    });
  }

  for (const net of NETWORKS) {
    const commune = communes.find((c) => c.code === net.commune)!;
    const data = {
      shortDescription: net.shortDescription,
      description: `<p>${net.shortDescription}</p>`,
      location: commune.name,
      communeId: commune.id,
      latitude: commune.latitude,
      longitude: commune.longitude,
      visible: true,
      active: true,
    };
    const network = await prisma.network.upsert({
      where: { name: net.name },
      create: { name: net.name, imageKey: PLACEHOLDER_KEY, ...data },
      update: data,
    });
    if (!net.referent) continue;
    const user = await account(
      { ...net.referent, email: referentEmail(net.referent) },
      'NONE',
    );
    const current = await prisma.networkMembership.findFirst({
      where: { userId: user.id, networkId: network.id, validUntil: null },
    });
    if (!current)
      await prisma.networkMembership.create({
        data: { userId: user.id, networkId: network.id, isReferent: true },
      });
  }
}

if (require.main === module) {
  const prisma = connect();
  Promise.resolve()
    .then(async () => {
      const password = checkEnv(process.env);
      await seed(prisma, password, () => uploadPlaceholder(process.env));
      console.log(
        `Jeu d'essai chargé : ${NETWORKS.length} réseaux, 1 admin national, ${REGIONAL_ADMINS.length} admins régionaux, ${NETWORKS.filter((x) => x.referent).length} référents.`,
      );
    })
    .catch((e: unknown) => {
      console.error(e instanceof Error ? e.message : e);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}
