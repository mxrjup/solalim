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
  const [firstName, lastName] = [values['first-name'], values['last-name']].map(
    (v) => v.trim(),
  );
  if ([firstName, lastName].some((v) => v.length < 1 || v.length > 100))
    throw new Error('--first-name et --last-name : 1 à 100 caractères.');
  const exists = new Error('Ce compte existe déjà. Rien n’a été changé.');
  if (await prisma.user.findUnique({ where: { email } })) throw exists;

  const password = temporaryPassword();
  const passwordHash = await hashPassword(password);
  // One transaction: the account and its journal line exist together, or the password is never lost.
  // No authorId: nobody is logged in for the first admin.
  await prisma
    .$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email,
          firstName,
          lastName,
          passwordHash,
          globalRole: 'NATIONAL_ADMIN',
          mustChangePassword: true,
          temporaryPasswordExpiresAt: temporaryPasswordExpiry(),
        },
      });
      await tx.journalEntry.create({
        data: { action: 'USER_CREATED', targetType: 'User', targetId: user.id },
      });
    })
    .catch((e: unknown) => {
      // A second run at the same time: the unique index on the address answers.
      throw (e as { code?: string }).code === 'P2002' ? exists : e;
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
