import { ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthUser, GlobalRole } from './auth.types';
import { NetworkAction, PermissionService } from './permission.service';

const user = (globalRole: GlobalRole): AuthUser => ({
  id: 7,
  email: 'a@example.org',
  firstName: 'A',
  lastName: 'B',
  globalRole,
  mustChangePassword: false,
});

/** Fake database: the commune of the network is in a region of the caller or not, the caller is referent of the network or not. */
function setup(inRegion: boolean, isReferent: boolean) {
  const commune = { count: jest.fn().mockResolvedValue(inRegion ? 1 : 0) };
  const networkMembership = {
    count: jest.fn().mockResolvedValue(isReferent ? 1 : 0),
  };
  return {
    commune,
    networkMembership,
    service: new PermissionService({
      commune,
      networkMembership,
    } as unknown as PrismaService),
  };
}

const network = { id: 3, communeId: 11 };
const withoutCommune = { id: 3, communeId: null };

describe('PermissionService.assertNetwork (R6: role x action x region)', () => {
  const actions: NetworkAction[] = ['create', 'edit', 'delete'];

  // [role, in a region of the account, referent of the network, [create, edit, delete] allowed]
  const table: [GlobalRole, boolean, boolean, [boolean, boolean, boolean]][] = [
    ['NATIONAL_ADMIN', false, false, [true, true, true]],
    ['REGIONAL_ADMIN', true, false, [true, true, true]],
    ['REGIONAL_ADMIN', false, false, [false, false, false]],
    ['REGIONAL_ADMIN', false, true, [false, true, false]], // referent outside the regions
    ['NONE', true, false, [false, false, false]],
    ['NONE', false, true, [false, true, false]], // referent: edit only
  ];

  it.each(table)(
    '%s, in region: %s, referent: %s',
    async (role, inRegion, isReferent, allowed) => {
      for (const [i, action] of actions.entries()) {
        const { service } = setup(inRegion, isReferent);
        const result = service.assertNetwork(
          user(role),
          action,
          action === 'create' ? { communeId: 11 } : network,
        );
        if (allowed[i]) await expect(result).resolves.toBeUndefined();
        else await expect(result).rejects.toThrow(ForbiddenException);
      }
    },
  );

  it('answers 403 with the code FORBIDDEN', async () => {
    const { service } = setup(false, false);
    await expect(
      service.assertNetwork(user('NONE'), 'delete', network),
    ).rejects.toMatchObject({
      response: { statusCode: 403, code: 'FORBIDDEN' },
    });
  });

  it('puts a network without commune in the perimeter of no regional admin', async () => {
    const { service, commune } = setup(true, false);
    await expect(
      service.assertNetwork(user('REGIONAL_ADMIN'), 'edit', withoutCommune),
    ).rejects.toThrow(ForbiddenException);
    expect(commune.count).not.toHaveBeenCalled();
  });

  it('counts only a current referent membership of that account and network', async () => {
    const { service, networkMembership } = setup(false, true);
    await service.assertNetwork(user('NONE'), 'edit', network);
    expect(networkMembership.count).toHaveBeenCalledWith({
      where: { userId: 7, networkId: 3, isReferent: true, validUntil: null },
    });
  });

  it('looks for the commune among the regions of the account', async () => {
    const { service, commune } = setup(true, false);
    await service.assertNetwork(user('REGIONAL_ADMIN'), 'delete', network);
    expect(commune.count).toHaveBeenCalledWith({
      where: { id: 11, region: { admins: { some: { userId: 7 } } } },
    });
  });

  it('refuses a creation without commune to a regional admin', async () => {
    const { service, commune } = setup(true, false);
    await expect(
      service.assertNetwork(user('REGIONAL_ADMIN'), 'create', {
        communeId: null,
      }),
    ).rejects.toThrow(ForbiddenException);
    expect(commune.count).not.toHaveBeenCalled();
  });
});

describe('PermissionService.networkScope', () => {
  const { service } = setup(false, false);
  const open = { visible: true, active: true };
  const referent = {
    memberships: {
      some: {
        userId: 7,
        validUntil: null,
        OR: [{ isReferent: true }, { isProducer: true }],
      },
    },
  };

  it('shows only visible and active networks to a visitor', () => {
    expect(service.networkScope(undefined)).toEqual({ OR: [open] });
  });

  it('shows every network to a national admin', () => {
    expect(service.networkScope(user('NATIONAL_ADMIN'))).toEqual({});
  });

  it('adds the networks of their regions for a regional admin', () => {
    expect(service.networkScope(user('REGIONAL_ADMIN'))).toEqual({
      OR: [
        open,
        { commune: { region: { admins: { some: { userId: 7 } } } } },
        referent,
      ],
    });
  });

  it('adds their own networks for a referent or a producer', () => {
    expect(service.networkScope(user('NONE'))).toEqual({
      OR: [open, referent],
    });
  });
});

describe('PermissionService.manageScope (scope=manage)', () => {
  const { service } = setup(false, false);
  const mine = (role: object) => ({
    memberships: { some: { userId: 7, validUntil: null, ...role } },
  });

  it('keeps every network for a national admin', () => {
    expect(service.manageScope(user('NATIONAL_ADMIN'))).toEqual({});
  });

  it('keeps the networks where the account is referent or producer, and the region of a regional admin', () => {
    const own = [mine({ isReferent: true }), mine({ isProducer: true })];
    expect(service.manageScope(user('NONE'))).toEqual({ OR: own });
    expect(service.manageScope(user('REGIONAL_ADMIN'))).toEqual({
      OR: [
        ...own,
        { commune: { region: { admins: { some: { userId: 7 } } } } },
      ],
    });
  });
});

describe('PermissionService accounts', () => {
  const { service } = setup(false, false);

  it('refuses an account without global role', () => {
    expect(() => service.assertManagesUsers(user('NONE'))).toThrow(
      ForbiddenException,
    );
    expect(() => service.userScope(user('NONE'))).toThrow(ForbiddenException);
    expect(() => service.assertNational(user('REGIONAL_ADMIN'))).toThrow(
      ForbiddenException,
    );
    expect(() => service.assertNational(user('NATIONAL_ADMIN'))).not.toThrow();
  });

  it('gives a national admin every account and a regional admin their referents only', () => {
    expect(service.userScope(user('NATIONAL_ADMIN'))).toEqual({});
    const referent = { isReferent: true, validUntil: null };
    expect(service.userScope(user('REGIONAL_ADMIN'))).toEqual({
      globalRole: 'NONE',
      memberships: {
        some: referent,
        none: {
          ...referent,
          network: {
            OR: [
              { communeId: null },
              { commune: { region: { admins: { none: { userId: 7 } } } } },
            ],
          },
        },
      },
    });
  });

  it('counts the networks outside the perimeter on assertManagedNetworks', async () => {
    const network = { count: jest.fn().mockResolvedValue(1) };
    const own = new PermissionService({ network } as unknown as PrismaService);
    await expect(
      own.assertManagedNetworks(user('REGIONAL_ADMIN'), [1, 2]),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      own.assertManagedNetworks(user('REGIONAL_ADMIN'), [1]),
    ).resolves.toBeUndefined();
  });
});
