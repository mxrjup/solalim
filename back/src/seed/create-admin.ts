// npm run create-admin -- --email name@example.org [--first-name Ada] [--last-name Martin]
// (after npm run build). Creates the first national admin and prints a temporary password once.
import { parseArgs } from 'node:util';
import { isEmail } from 'class-validator';
import { PrismaClient } from '../../generated/prisma/client';
import { hashPassword, normalizeEmail } from '../auth/password';
import {
  temporaryPassword,
  temporaryPasswordExpiry,
} from '../auth/temporary-password';
import { connect } from './connect';

export async function createAdmin(
  prisma: PrismaClient,
  args: string[],
): Promise<string> {
  const { values } = parseArgs({
    args,
    options: {
      email: { type: 'string' },
      'first-name': { type: 'string', default: 'Admin' },
      'last-name': { type: 'string', default: 'National' },
    },
  });
  const email = normalizeEmail(values.email ?? '');
  if (!isEmail(email) || email.length > 254)
    throw new Error('Donner une adresse valide : --email nom@exemple.fr');
  if (await prisma.user.findUnique({ where: { email } }))
    throw new Error('Ce compte existe déjà. Rien n’a été changé.');

  const password = temporaryPassword();
  const user = await prisma.user.create({
    data: {
      email,
      firstName: values['first-name'],
      lastName: values['last-name'],
      passwordHash: await hashPassword(password),
      globalRole: 'NATIONAL_ADMIN',
      mustChangePassword: true,
      temporaryPasswordExpiresAt: temporaryPasswordExpiry(),
    },
  });
  await prisma.journalEntry.create({
    data: { action: 'USER_CREATED', targetType: 'User', targetId: user.id },
  });
  return password;
}

if (require.main === module) {
  const prisma = connect();
  createAdmin(prisma, process.argv.slice(2))
    .then((password) =>
      console.log(
        `Admin national créé. Mot de passe temporaire (affiché une seule fois, valable 7 jours) : ${password}`,
      ),
    )
    .catch((e: unknown) => {
      console.error(e instanceof Error ? e.message : e);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}
