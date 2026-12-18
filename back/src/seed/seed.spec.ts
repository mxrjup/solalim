import { PrismaClient } from '../../generated/prisma/client';
import { seed } from './seed';
import { NETWORKS, OPEN_REGIONS, REGIONAL_ADMINS } from './seed-data';

const regions = OPEN_REGIONS.map((code, i) => ({ id: i + 1, code }));
const communes = NETWORKS.map((n, i) => ({
  id: i + 100,
  code: n.commune,
  name: `Commune ${i}`,
  latitude: null,
  longitude: null,
}));

function setup(
  over: {
    regions?: object[];
    communes?: object[];
    membership?: object | null;
  } = {},
) {
  let userId = 0;
  const prisma = {
    region: {
      findMany: jest.fn().mockResolvedValue(over.regions ?? regions),
      updateMany: jest.fn().mockResolvedValue({}),
    },
    commune: {
      findMany: jest.fn().mockResolvedValue(over.communes ?? communes),
    },
    user: { upsert: jest.fn(() => Promise.resolve({ id: ++userId })) },
    regionAdmin: { upsert: jest.fn().mockResolvedValue({}) },
    network: { upsert: jest.fn(() => Promise.resolve({ id: 50 })) },
    networkMembership: {
      findFirst: jest.fn().mockResolvedValue(over.membership ?? null),
      create: jest.fn().mockResolvedValue({}),
    },
  };
  const beforeWrite = jest.fn().mockResolvedValue(undefined);
  return {
    prisma,
    beforeWrite,
    run: () =>
      seed(prisma as unknown as PrismaClient, 'a test password', beforeWrite),
  };
}

const writes = (p: ReturnType<typeof setup>['prisma']) => [
  p.region.updateMany,
  p.user.upsert,
  p.regionAdmin.upsert,
  p.network.upsert,
  p.networkMembership.create,
];

describe('seed', () => {
  it.each([
    ['a region', { regions: regions.slice(1) }, 'migrate deploy'],
    ['a commune', { communes: communes.slice(1) }, 'import-communes'],
  ])(
    'stops with a clear message when %s is missing, before any write',
    async (_n, over, message) => {
      const { run, prisma, beforeWrite } = setup(over);
      await expect(run()).rejects.toThrow(message);
      expect(beforeWrite).not.toHaveBeenCalled();
      for (const write of writes(prisma)) expect(write).not.toHaveBeenCalled();
    },
  );

  it('writes the test data by upsert: 25 networks, 24 accounts, 3 regional links, 20 referent memberships', async () => {
    const { run, prisma, beforeWrite } = setup();
    await run();

    expect(beforeWrite).toHaveBeenCalledTimes(1);
    expect(prisma.region.updateMany).toHaveBeenCalledWith({
      where: { code: { in: [...OPEN_REGIONS] } },
      data: { open: true },
    });
    expect(prisma.network.upsert).toHaveBeenCalledTimes(25);
    expect(prisma.user.upsert).toHaveBeenCalledTimes(
      1 + REGIONAL_ADMINS.length + 20,
    );
    expect(prisma.regionAdmin.upsert).toHaveBeenCalledTimes(3);
    expect(prisma.networkMembership.create).toHaveBeenCalledTimes(20);
    const first = (
      prisma.network.upsert.mock.calls[0] as unknown as [
        { where: object; create: { imageKey: string } },
      ]
    )[0];
    expect(first.where).toEqual({ name: NETWORKS[0].name });
    expect(first.create.imageKey).toBe('seed-placeholder.png');
  });

  it('on a second run creates no membership when a current one exists', async () => {
    const { run, prisma } = setup({ membership: { id: 1 } });
    await run();
    expect(prisma.networkMembership.findFirst).toHaveBeenCalledTimes(20);
    expect(prisma.networkMembership.create).not.toHaveBeenCalled();
    expect(prisma.network.upsert).toHaveBeenCalledTimes(25);
  });

  it('gives every account the same hash, with the seed password and no temporary state', async () => {
    const { run, prisma } = setup();
    await run();
    const rows = (
      prisma.user.upsert.mock.calls as unknown as [
        { update: { passwordHash: string; mustChangePassword: boolean } },
      ][]
    ).map(([c]) => c.update);
    expect(new Set(rows.map((r) => r.passwordHash)).size).toBe(1);
    expect(rows[0].passwordHash).toMatch(/^scrypt\$/);
    expect(rows.every((r) => r.mustChangePassword === false)).toBe(true);
  });
});
