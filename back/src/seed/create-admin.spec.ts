import { PrismaClient } from '../../generated/prisma/client';
import { verifyPassword } from '../auth/password';
import { createAdmin } from './create-admin';

function setup(existing: object | null = null) {
  const tx = {
    user: { create: jest.fn().mockResolvedValue({ id: 9 }) },
    journalEntry: { create: jest.fn().mockResolvedValue({}) },
  };
  const prisma = {
    user: { findUnique: jest.fn().mockResolvedValue(existing) },
    $transaction: jest.fn((run: (t: typeof tx) => Promise<void>) => run(tx)),
  };
  return {
    prisma,
    tx,
    run: (args: string[]) =>
      createAdmin(prisma as unknown as PrismaClient, args),
  };
}

describe('createAdmin', () => {
  it('creates a national admin with a temporary password, and its journal line in the same transaction', async () => {
    const { run, tx, prisma } = setup();
    const before = Date.now();

    const password = await run(['--email', ' Ada@Example.org ']);

    expect(password).toMatch(/^[a-zA-Z2-9]{16}$/);
    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { email: 'ada@example.org' },
    });
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    const data = (
      tx.user.create.mock.calls[0] as [{ data: Record<string, unknown> }]
    )[0].data;
    expect(data).toMatchObject({
      email: 'ada@example.org',
      firstName: 'Admin',
      lastName: 'National',
      globalRole: 'NATIONAL_ADMIN',
      mustChangePassword: true,
    });
    expect(await verifyPassword(password, data.passwordHash as string)).toBe(
      true,
    );
    const expiry = (data.temporaryPasswordExpiresAt as Date).getTime();
    expect(expiry - before).toBeGreaterThan(7 * 24 * 3600 * 1000 - 5000);
    expect(expiry - before).toBeLessThan(7 * 24 * 3600 * 1000 + 5000);
    expect(tx.journalEntry.create).toHaveBeenCalledWith({
      data: { action: 'USER_CREATED', targetType: 'User', targetId: 9 },
    });
  });

  it('trims the names and keeps the ones given', async () => {
    const { run, tx } = setup();
    await run([
      '--email',
      'a@example.org',
      '--first-name',
      ' Ada ',
      '--last-name',
      'Martin',
    ]);
    const { data } = (
      tx.user.create.mock.calls[0] as [{ data: Record<string, unknown> }]
    )[0];
    expect([data.firstName, data.lastName]).toEqual(['Ada', 'Martin']);
  });

  it.each([
    [[]],
    [['--email', 'nope']],
    [['--email', `${'a'.repeat(250)}@example.org`]],
  ])('refuses an address that is missing or not valid: %j', async (args) => {
    const { run, prisma } = setup();
    await expect(run(args)).rejects.toThrow('adresse valide');
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it.each([['  '], ['x'.repeat(101)]])(
    'refuses an empty or too long name: %j',
    async (name) => {
      const { run, prisma } = setup();
      await expect(
        run(['--email', 'a@example.org', '--first-name', name]),
      ).rejects.toThrow('1 à 100');
      await expect(
        run(['--email', 'a@example.org', '--last-name', name]),
      ).rejects.toThrow('1 à 100');
      expect(prisma.$transaction).not.toHaveBeenCalled();
    },
  );

  it('refuses an account that exists, without writing', async () => {
    const { run, prisma } = setup({ id: 1 });
    await expect(run(['--email', 'a@example.org'])).rejects.toThrow(
      'existe déjà',
    );
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('turns a unique index error (two runs at once) into the same message', async () => {
    const { run, prisma } = setup();
    prisma.$transaction.mockRejectedValue(
      Object.assign(new Error('unique'), { code: 'P2002' }),
    );
    await expect(run(['--email', 'a@example.org'])).rejects.toThrow(
      'existe déjà',
    );
  });

  it('lets any other database error through', async () => {
    const { run, prisma } = setup();
    prisma.$transaction.mockRejectedValue(new Error('db down'));
    await expect(run(['--email', 'a@example.org'])).rejects.toThrow('db down');
  });
});
