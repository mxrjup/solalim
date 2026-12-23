import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { imageFile } from 'test/images';
import { Network, Prisma } from '../../generated/prisma/client';
import type { AuthUser } from '../auth/auth.types';
import { PermissionService } from '../auth/permission.service';
import { MinioService } from '../minio/minio.service';
import { PrismaService } from '../prisma/prisma.service';
import { NetworkService, PAGE_SIZE } from './network.service';

const row: Network & { commune: null } = {
  id: 1,
  name: 'Réseau',
  description: null,
  shortDescription: null,
  location: 'Montpellier',
  communeId: null,
  commune: null,
  latitude: null,
  longitude: null,
  visible: true,
  active: true,
  autoValidate: false,
  createdAt: new Date('2026-01-01'),
  updatedAt: new Date('2026-01-02'),
  imageKey: 'old.png',
};

const montpellier = { id: 11, latitude: 43.61, longitude: 3.87 };
const scope = { OR: [{ visible: true, active: true }] };
const include = {
  commune: {
    select: {
      code: true,
      name: true,
      department: true,
      region: { select: { code: true, name: true } },
    },
  },
};

const user: AuthUser = {
  id: 5,
  email: 'a@example.org',
  firstName: 'A',
  lastName: 'B',
  globalRole: 'NATIONAL_ADMIN',
  mustChangePassword: false,
};

const prismaError = (code: string) =>
  new Prisma.PrismaClientKnownRequestError('error', {
    code,
    clientVersion: 'test',
  });

/** The `data` of the first network.create call. */
const createData = (network: { create: jest.Mock }) =>
  (network.create.mock.calls[0] as [{ data: Record<string, unknown> }])[0].data;

function setup() {
  const network = {
    findMany: jest.fn(),
    count: jest.fn().mockResolvedValue(0),
    findFirst: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  };
  const minio = {
    uploadImage: jest.fn().mockResolvedValue('new.png'),
    remove: jest.fn(),
    publicUrl: (key: string) => `/image/network/${key}`,
  };
  const commune = { findUnique: jest.fn().mockResolvedValue(montpellier) };
  // The log goes through `tx` only: the line written outside the transaction is a separate mock.
  const journalEntry = { create: jest.fn() };
  const outsideJournal = { create: jest.fn() };
  // The transaction runs its callback at once: nothing is rolled back here.
  const $transaction = jest.fn((fn: (tx: unknown) => unknown) =>
    fn({ network, journalEntry }),
  );
  const permissions = {
    assertNetwork: jest.fn().mockResolvedValue(undefined),
    isNetworkAdmin: jest.fn().mockResolvedValue(true),
    networkScope: jest.fn().mockReturnValue(scope),
    assertManagesUsers: jest.fn(),
    managedNetworks: jest.fn().mockReturnValue({ managed: true }),
    manageScope: jest.fn().mockReturnValue({ manage: true }),
  };
  const service = new NetworkService(
    {
      network,
      commune,
      journalEntry: outsideJournal,
      $transaction,
    } as unknown as PrismaService,
    minio as unknown as MinioService,
    permissions as unknown as PermissionService,
  );
  return {
    service,
    network,
    commune,
    minio,
    permissions,
    journalEntry,
    outsideJournal,
    $transaction,
  };
}

describe('NetworkService', () => {
  describe('list', () => {
    it('returns one page with public image URLs', async () => {
      const { service, network } = setup();
      network.findMany.mockResolvedValue([row]);
      network.count.mockResolvedValue(21);

      const result = await service.list(3);

      const where = { AND: [scope, {}] };
      expect(network.findMany).toHaveBeenCalledWith({
        where,
        include,
        skip: 2 * PAGE_SIZE,
        take: PAGE_SIZE,
        orderBy: { id: 'asc' },
      });
      expect(network.count).toHaveBeenCalledWith({ where });
      expect(result.items).toEqual([
        expect.objectContaining({ id: 1, imageUrl: '/image/network/old.png' }),
      ]);
      expect(result.items[0]).not.toHaveProperty('imageKey');
      expect(result).toMatchObject({
        total: 21,
        pageSize: PAGE_SIZE,
      });
    });

    it('keeps the networks of the account scope, in one region if asked', async () => {
      const { service, network, permissions } = setup();
      network.findMany.mockResolvedValue([]);

      await service.list(1, user, '76');

      expect(permissions.networkScope).toHaveBeenCalledWith(user);
      expect(network.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { AND: [scope, { commune: { region: { code: '76' } } }] },
        }),
      );
    });

    it('lists only what the account manages or produces for with scope=manage, and needs a session', async () => {
      const { service, network, permissions } = setup();
      network.findMany.mockResolvedValue([]);

      await service.list(1, user, undefined, undefined, 'manage');

      expect(permissions.manageScope).toHaveBeenCalledWith(user);
      expect(network.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { AND: [{ manage: true }, {}] } }),
      );
      await expect(
        service.list(1, undefined, undefined, undefined, 'manage'),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it('searches every word in name, short description, commune and department, ignoring accents', async () => {
      const { service, network } = setup();
      const montpellierRow = {
        ...row,
        id: 2,
        name: 'Panier du Terroir',
        shortDescription: 'Légumes bio',
        commune: {
          code: '34172',
          name: 'Montpellier',
          department: '34',
          region: { code: '76', name: 'Occitanie' },
        },
      };
      const other = { ...row, id: 3, name: 'Les Amap de Lyon' };
      const coeur = { ...row, id: 4, name: 'Cœur de ville' };
      network.findMany.mockResolvedValue([montpellierRow, other, coeur]);

      const ids = async (q: string) =>
        (await service.list(1, undefined, undefined, q)).items.map((n) => n.id);

      await expect(ids('LÉGUMES montpellier')).resolves.toEqual([2]);
      await expect(ids('terroir 34')).resolves.toEqual([2]);
      await expect(ids('amap')).resolves.toEqual([3]);
      await expect(ids('legumes lyon')).resolves.toEqual([]);
      await expect(ids('Légumes')).resolves.toEqual([2]);
      await expect(ids('COEUR')).resolves.toEqual([4]);
      expect(network.findMany).toHaveBeenCalledWith({
        where: { AND: [scope, {}] },
        include,
        orderBy: { id: 'asc' },
      });
    });

    it('keeps the account scope and the region when it searches', async () => {
      const { service, network, permissions } = setup();
      network.findMany.mockResolvedValue([]);

      await service.list(1, user, '76', 'panier');

      expect(permissions.networkScope).toHaveBeenCalledWith(user);
      expect(network.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { AND: [scope, { commune: { region: { code: '76' } } }] },
        }),
      );
    });

    it('pages the search result and counts the networks found', async () => {
      const { service, network } = setup();
      network.findMany.mockResolvedValue(
        Array.from({ length: 12 }, (_, i) => ({
          ...row,
          id: i + 1,
          name: `Panier ${i}`,
        })),
      );

      const page2 = await service.list(2, undefined, undefined, 'panier');

      expect(page2.total).toBe(12);
      expect(page2.items.map((n) => n.id)).toEqual([11, 12]);
      expect(network.count).not.toHaveBeenCalled();
    });

    it('treats a search of spaces as no search', async () => {
      const { service, network } = setup();
      network.findMany.mockResolvedValue([row]);
      await service.list(1, undefined, undefined, '   ');
      expect(network.count).toHaveBeenCalled();
    });

    it('returns an empty list after the last page', async () => {
      const { service, network } = setup();
      network.findMany.mockResolvedValue([]);
      network.count.mockResolvedValue(5);
      await expect(service.list(99)).resolves.toEqual({
        items: [],
        total: 5,
        pageSize: PAGE_SIZE,
      });
    });
  });

  describe('options', () => {
    it('lists the managed networks by start of name, light', async () => {
      const { service, network, permissions } = setup();
      network.findMany.mockResolvedValue([]);
      const user = { id: 2, globalRole: 'REGIONAL_ADMIN' } as AuthUser;

      await service.options(user, 'pan', 5);

      expect(permissions.assertManagesUsers).toHaveBeenCalledWith(user);
      expect(permissions.managedNetworks).toHaveBeenCalledWith(user);
      const [args] = (network.findMany.mock.calls as unknown[][])[0] as [
        { where: object; select: object; take: number },
      ];
      expect(args.where).toEqual({
        managed: true,
        name: { startsWith: 'pan', mode: 'insensitive' },
      });
      expect(Object.keys(args.select).sort()).toEqual([
        'commune',
        'id',
        'name',
      ]);
      expect(args.take).toBe(5);
    });

    it('defaults to every managed network, 20 at most', async () => {
      const { service, network, permissions } = setup();
      permissions.managedNetworks.mockReturnValue({});
      network.findMany.mockResolvedValue([]);

      await service.options({
        id: 1,
        globalRole: 'NATIONAL_ADMIN',
      } as AuthUser);

      expect(network.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { name: { startsWith: '', mode: 'insensitive' } },
          take: 20,
        }),
      );
    });

    it('refuses an account that manages no account', async () => {
      const { service, network, permissions } = setup();
      permissions.assertManagesUsers.mockImplementation(() => {
        throw new ForbiddenException();
      });
      await expect(
        service.options({ id: 3, globalRole: 'NONE' } as AuthUser),
      ).rejects.toThrow(ForbiddenException);
      expect(network.findMany).not.toHaveBeenCalled();
    });
  });

  describe('map', () => {
    it('keeps visible and active networks with a position, with no image or description', async () => {
      const { service, network } = setup();
      const commune = { code: '34172', name: 'Montpellier' };
      network.findMany.mockResolvedValue([
        { id: 1, name: 'A', latitude: 43.6, longitude: 3.9, commune },
      ]);

      const points = await service.map();

      const [args] = (network.findMany.mock.calls as unknown[][])[0] as [
        { where: object; select: object; orderBy: object },
      ];
      expect(args.where).toEqual({
        visible: true,
        active: true,
        latitude: { not: null },
        longitude: { not: null },
      });
      // Light answer: no image, no description, no dates.
      expect(args).toMatchObject({ orderBy: { id: 'asc' } });
      expect(Object.keys(args.select).sort()).toEqual([
        'commune',
        'id',
        'latitude',
        'longitude',
        'name',
      ]);
      expect(points).toEqual([
        { id: 1, name: 'A', latitude: 43.6, longitude: 3.9, commune },
      ]);
    });
  });

  describe('get', () => {
    it('throws NotFound for an unknown id or a network outside the scope', async () => {
      const { service, network, permissions } = setup();
      network.findFirst.mockResolvedValue(null);
      await expect(service.get(42)).rejects.toThrow(NotFoundException);
      expect(permissions.networkScope).toHaveBeenCalledWith(undefined);
      expect(network.findFirst).toHaveBeenCalledWith({
        where: { AND: [{ id: 42 }, scope] },
        include,
      });
    });
  });

  describe('create', () => {
    it('uploads the image, then stores the row with its key', async () => {
      const { service, network } = setup();
      network.create.mockResolvedValue({ ...row, imageKey: 'new.png' });

      const result = await service.create(
        user,
        { name: 'Réseau', description: '', location: 'Montpellier' },
        imageFile(),
      );

      expect(network.create).toHaveBeenCalledWith({
        data: {
          name: 'Réseau',
          description: null,
          location: 'Montpellier',
          shortDescription: undefined,
          communeId: undefined,
          visible: undefined,
          active: undefined,
          imageKey: 'new.png',
        },
        include,
      });
      expect(result.imageUrl).toBe('/image/network/new.png');
    });

    it('places the network at the centre of its commune and checks the rights on that commune', async () => {
      const { service, network, commune, permissions } = setup();
      network.create.mockResolvedValue(row);

      await service.create(
        user,
        {
          name: 'Réseau',
          communeCode: '34172',
          shortDescription: 'Court',
          visible: false,
        },
        imageFile(),
      );

      expect(commune.findUnique).toHaveBeenCalledWith({
        where: { code: '34172' },
        select: { id: true, latitude: true, longitude: true },
      });
      expect(permissions.assertNetwork).toHaveBeenCalledWith(user, 'create', {
        communeId: 11,
      });
      expect(createData(network)).toMatchObject({
        communeId: 11,
        latitude: 43.61,
        longitude: 3.87,
        shortDescription: 'Court',
        visible: false,
      });
    });

    it('keeps a position that is given', async () => {
      const { service, network } = setup();
      network.create.mockResolvedValue(row);

      await service.create(
        user,
        {
          name: 'Réseau',
          communeCode: '34172',
          latitude: 43.6,
          longitude: 3.9,
        },
        imageFile(),
      );

      expect(createData(network)).toMatchObject({
        latitude: 43.6,
        longitude: 3.9,
      });
    });

    it('answers 400 for an unknown commune, before any upload', async () => {
      const { service, commune, minio } = setup();
      commune.findUnique.mockResolvedValue(null);

      await expect(
        service.create(
          user,
          { name: 'Réseau', communeCode: '99999' },
          imageFile(),
        ),
      ).rejects.toThrow(BadRequestException);
      expect(minio.uploadImage).not.toHaveBeenCalled();
    });

    it('removes the uploaded image and returns 409 when the name is taken', async () => {
      const { service, network, minio } = setup();
      network.create.mockRejectedValue(prismaError('P2002'));

      await expect(
        service.create(user, { name: 'Réseau' }, imageFile()),
      ).rejects.toThrow(ConflictException);
      expect(minio.remove).toHaveBeenCalledWith('new.png');
    });

    it('does not write the row when the upload fails', async () => {
      const { service, network, minio } = setup();
      minio.uploadImage.mockRejectedValue(new Error('minio down'));

      await expect(
        service.create(user, { name: 'Réseau' }, imageFile()),
      ).rejects.toThrow('minio down');
      expect(network.create).not.toHaveBeenCalled();
    });
  });

  describe('rights', () => {
    const denied = new ForbiddenException();

    it('checks the rights before any upload or write', async () => {
      const { service, network, minio, permissions } = setup();
      network.findFirst.mockResolvedValue(row);
      permissions.assertNetwork.mockRejectedValue(denied);

      await expect(
        service.create(user, { name: 'Réseau' }, imageFile()),
      ).rejects.toBe(denied);
      await expect(
        service.update(user, 1, { name: 'Réseau' }, imageFile()),
      ).rejects.toBe(denied);
      await expect(service.delete(user, 1)).rejects.toBe(denied);

      expect(permissions.assertNetwork.mock.calls).toEqual([
        [user, 'create', { communeId: null }],
        [user, 'edit', row],
        [user, 'delete', row],
      ]);
      expect(minio.uploadImage).not.toHaveBeenCalled();
      expect(network.create).not.toHaveBeenCalled();
      expect(network.update).not.toHaveBeenCalled();
      expect(network.delete).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('leaves the image column alone when no file is sent', async () => {
      const { service, network, minio } = setup();
      network.findFirst.mockResolvedValue(row);
      network.update.mockResolvedValue(row);

      await service.update(user, 1, { name: 'Nouveau' });

      expect(network.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: {
          name: 'Nouveau',
          description: undefined,
          location: undefined,
          shortDescription: undefined,
          communeId: undefined,
          visible: undefined,
          active: undefined,
          imageKey: undefined,
        },
        include,
      });
      expect(minio.uploadImage).not.toHaveBeenCalled();
      expect(minio.remove).not.toHaveBeenCalled();
    });

    it('looks for the network in the scope of the account: a hidden one outside it is 404', async () => {
      const { service, network } = setup();
      network.findFirst.mockResolvedValue(null);

      await expect(service.update(user, 7, { name: 'x' })).rejects.toThrow(
        NotFoundException,
      );
      expect(network.findFirst).toHaveBeenCalledWith({
        where: { AND: [{ id: 7 }, scope] },
      });
    });

    it('checks the rights on the new commune too when it changes', async () => {
      const { service, network, permissions } = setup();
      network.findFirst.mockResolvedValue({ ...row, communeId: 5 });
      network.update.mockResolvedValue(row);

      await service.update(user, 1, { name: 'Réseau', communeCode: '34172' });

      expect(permissions.assertNetwork.mock.calls).toEqual([
        [user, 'edit', { ...row, communeId: 5 }],
        [user, 'create', { communeId: 11 }],
      ]);
    });

    it('refuses a referent who changes `active` with 403 FIELD_NOT_ALLOWED, and writes nothing', async () => {
      const { service, network, permissions, minio } = setup();
      network.findFirst.mockResolvedValue(row);
      permissions.isNetworkAdmin.mockResolvedValue(false);

      const error = await service
        .update(user, 1, { name: 'Réseau', active: false })
        .catch((e: unknown) => e);

      expect(error).toMatchObject({
        status: 403,
        response: { code: 'FIELD_NOT_ALLOWED' },
      });
      expect(network.update).not.toHaveBeenCalled();
      expect(minio.uploadImage).not.toHaveBeenCalled();
    });

    it('lets a referent send `active` back unchanged, and change `visible`', async () => {
      const { service, network, permissions } = setup();
      network.findFirst.mockResolvedValue(row);
      network.update.mockResolvedValue(row);
      permissions.isNetworkAdmin.mockResolvedValue(false);

      await service.update(user, 1, {
        name: 'Réseau',
        active: true,
        visible: false,
      });

      expect(network.update).toHaveBeenCalledTimes(1);
    });

    it('does not check the role when `active` is not sent', async () => {
      const { service, network, permissions } = setup();
      network.findFirst.mockResolvedValue(row);
      network.update.mockResolvedValue(row);

      await service.update(user, 1, { name: 'Réseau', visible: false });

      expect(permissions.isNetworkAdmin).not.toHaveBeenCalled();
    });

    it('does not check again when the commune stays the same', async () => {
      const { service, network, permissions } = setup();
      network.findFirst.mockResolvedValue({ ...row, communeId: 11 });
      network.update.mockResolvedValue(row);

      await service.update(user, 1, { name: 'Réseau', communeCode: '34172' });

      expect(permissions.assertNetwork).toHaveBeenCalledTimes(1);
      // Same commune: the position and the commune stay as they are.
      const data = (
        network.update.mock.calls[0] as [{ data: Record<string, unknown> }]
      )[0].data;
      expect(data).not.toHaveProperty('latitude');
      expect(data.communeId).toBeUndefined();
    });

    it('removes the old image only after the row points to the new one', async () => {
      const { service, network, minio } = setup();
      network.findFirst.mockResolvedValue(row);
      network.update.mockResolvedValue({ ...row, imageKey: 'new.png' });

      const result = await service.update(
        user,
        1,
        { name: 'Réseau' },
        imageFile(),
      );

      expect(minio.remove).toHaveBeenCalledTimes(1);
      expect(minio.remove).toHaveBeenCalledWith('old.png');
      expect(
        minio.remove.mock.invocationCallOrder[0] >
          network.update.mock.invocationCallOrder[0],
      ).toBe(true);
      expect(result.imageUrl).toBe('/image/network/new.png');
    });

    it('keeps the old image and removes only the new one when the row update fails', async () => {
      const { service, network, minio } = setup();
      network.findFirst.mockResolvedValue(row);
      network.update.mockRejectedValue(prismaError('P2002'));

      await expect(
        service.update(user, 1, { name: 'Pris' }, imageFile()),
      ).rejects.toThrow(ConflictException);
      expect(minio.remove).toHaveBeenCalledTimes(1);
      expect(minio.remove).toHaveBeenCalledWith('new.png');
    });

    it('returns 404 and touches no image for an unknown id', async () => {
      const { service, network, minio } = setup();
      network.findFirst.mockResolvedValue(null);

      await expect(
        service.update(user, 42, { name: 'x' }, imageFile()),
      ).rejects.toThrow(NotFoundException);
      expect(minio.uploadImage).not.toHaveBeenCalled();
      expect(minio.remove).not.toHaveBeenCalled();
    });
  });

  describe('position (#384)', () => {
    const lastData = (network: { update: jest.Mock }) =>
      (
        network.update.mock.calls.at(-1) as [{ data: Record<string, unknown> }]
      )[0].data;

    it('reads a Plus Code, or two numbers', async () => {
      const { service, network } = setup();
      network.findFirst.mockResolvedValue(row);
      network.update.mockResolvedValue(row);

      await service.update(user, 1, {
        name: row.name,
        plusCode: '8FW4V75V+8Q',
      });
      // The Eiffel Tower, the example of the producer screen.
      expect(lastData(network)).toMatchObject({
        latitude: expect.closeTo(48.858, 2) as number,
        longitude: expect.closeTo(2.2945, 2) as number,
      });

      await service.update(user, 1, {
        name: row.name,
        latitude: 43.6119,
        longitude: 3.8772,
      });
      expect(lastData(network)).toMatchObject({
        latitude: 43.6119,
        longitude: 3.8772,
      });
    });

    it('treats a null Plus Code or latitude (JSON body) as not given, not as a crash', async () => {
      const { service, network } = setup();
      network.findFirst.mockResolvedValue(row);
      network.update.mockResolvedValue(row);

      await service.update(user, 1, {
        name: row.name,
        plusCode: null as unknown as string,
        latitude: null as unknown as number,
      });

      expect(lastData(network)).not.toHaveProperty('latitude');
    });

    it('answers 400 for a bad Plus Code or two ways at once, before any upload', async () => {
      const { service, network, minio } = setup();
      network.findFirst.mockResolvedValue(row);

      await expect(
        service.update(user, 1, { name: 'x', plusCode: 'nope' }, imageFile()),
      ).rejects.toThrow(BadRequestException);
      await expect(
        service.update(user, 1, {
          name: 'x',
          plusCode: '8FW4V75V+8Q',
          resetPosition: true,
        }),
      ).rejects.toThrow(BadRequestException);
      await expect(
        service.update(user, 1, {
          name: 'x',
          plusCode: '8FW4V75V+8Q',
          latitude: 1,
          longitude: 1,
        }),
      ).rejects.toThrow(BadRequestException);
      expect(minio.uploadImage).not.toHaveBeenCalled();
      expect(network.update).not.toHaveBeenCalled();
    });

    it('puts the position back to the centre of the current commune', async () => {
      const { service, network, commune } = setup();
      network.findFirst.mockResolvedValue({ ...row, communeId: 11 });
      network.update.mockResolvedValue(row);
      commune.findUnique.mockResolvedValue({
        latitude: 43.61,
        longitude: 3.87,
      });

      await service.update(user, 1, { name: row.name, resetPosition: true });

      expect(commune.findUnique).toHaveBeenCalledWith({
        where: { id: 11 },
        select: { latitude: true, longitude: true },
      });
      expect(lastData(network)).toMatchObject({
        latitude: 43.61,
        longitude: 3.87,
      });
    });

    it('clears the position when there is no commune or the commune has no centre', async () => {
      const { service, network, commune } = setup();
      network.findFirst.mockResolvedValue({ ...row, communeId: null });
      network.update.mockResolvedValue(row);

      await service.update(user, 1, { name: row.name, resetPosition: true });
      expect(lastData(network)).toMatchObject({
        latitude: null,
        longitude: null,
      });

      network.findFirst.mockResolvedValue({ ...row, communeId: 11 });
      commune.findUnique.mockResolvedValue({ latitude: null, longitude: null });
      await service.update(user, 1, { name: row.name, resetPosition: true });
      expect(lastData(network)).toMatchObject({
        latitude: null,
        longitude: null,
      });
    });

    it('takes the centre of the new commune for resetPosition, without a second query, and the Plus Code wins over a commune', async () => {
      const { service, network, commune } = setup();
      network.findFirst.mockResolvedValue({ ...row, communeId: 5 });
      network.update.mockResolvedValue(row);

      await service.update(user, 1, {
        name: row.name,
        communeCode: '34172',
        resetPosition: true,
      });
      expect(lastData(network)).toMatchObject({
        communeId: 11,
        latitude: montpellier.latitude,
        longitude: montpellier.longitude,
      });
      expect(commune.findUnique).toHaveBeenCalledTimes(1); // the new commune only

      await service.update(user, 1, {
        name: row.name,
        communeCode: '34172',
        plusCode: '8FW4V75V+8Q',
      });
      expect(lastData(network)).toMatchObject({
        communeId: 11,
        latitude: expect.closeTo(48.858, 2) as number,
      });
    });

    it('creates a network at a given position, or at the centre of its commune', async () => {
      const { service, network } = setup();
      network.create.mockResolvedValue(row);

      await service.create(
        user,
        { name: 'Réseau', communeCode: '34172', plusCode: '8FW4V75V+8Q' },
        imageFile(),
      );
      expect(createData(network)).toMatchObject({
        latitude: expect.closeTo(48.858, 2) as number,
      });

      network.create.mockClear();
      await service.create(
        user,
        { name: 'Réseau', communeCode: '34172', resetPosition: true },
        imageFile(),
      );
      expect(createData(network)).toMatchObject({
        latitude: montpellier.latitude,
        longitude: montpellier.longitude,
      });
    });

    it('names the position in the log only when it moves', async () => {
      const { service, network, journalEntry } = setup();
      const placed = { ...row, latitude: 43.61, longitude: 3.87 };
      network.findFirst.mockResolvedValue(placed);
      network.update.mockResolvedValue(placed);

      await service.update(user, 1, {
        name: row.name,
        latitude: 43.61,
        longitude: 3.87,
      });
      expect(journalEntry.create).not.toHaveBeenCalled();

      await service.update(user, 1, {
        name: row.name,
        latitude: 44,
        longitude: 3.87,
      });
      expect(journalEntry.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          details: { changed: ['latitude'] },
        }) as unknown,
      });
    });

    it('keeps the position when nothing is sent', async () => {
      const { service, network } = setup();
      network.findFirst.mockResolvedValue(row);
      network.update.mockResolvedValue(row);

      await service.update(user, 1, { name: row.name });

      expect(lastData(network)).not.toHaveProperty('latitude');
    });
  });

  describe('action log (ADR 0005, section 8)', () => {
    const logged = (journalEntry: { create: jest.Mock }) =>
      journalEntry.create.mock.calls.map(
        (call: unknown[]) => (call[0] as { data: unknown }).data,
      );

    it('writes NETWORK_CREATED in the transaction of the creation', async () => {
      const { service, network, journalEntry, outsideJournal, $transaction } =
        setup();
      network.create.mockResolvedValue({ ...row, id: 9 });

      await service.create(user, { name: 'Réseau' }, imageFile());

      expect($transaction).toHaveBeenCalledTimes(1);
      expect(outsideJournal.create).not.toHaveBeenCalled();
      expect(logged(journalEntry)).toEqual([
        {
          action: 'NETWORK_CREATED',
          authorId: user.id,
          targetType: 'Network',
          targetId: 9,
          details: undefined,
        },
      ]);
    });

    it('writes NETWORK_UPDATED with the names of the changed fields only', async () => {
      const { service, network, journalEntry } = setup();
      network.findFirst.mockResolvedValue(row);
      network.update.mockResolvedValue(row);

      await service.update(
        user,
        1,
        { name: 'Nouveau', visible: false, active: true },
        imageFile(),
      );

      expect(logged(journalEntry)).toEqual([
        expect.objectContaining({
          action: 'NETWORK_UPDATED',
          targetId: 1,
          // `active` is sent back as it is: not a change.
          details: { changed: ['name', 'visible', 'image'] },
        }),
      ]);
    });

    it('names the position and the commune when they change, and an empty text equal to null is no change', async () => {
      const { service, network, journalEntry } = setup();
      network.findFirst.mockResolvedValue({ ...row, communeId: 5 });
      network.update.mockResolvedValue(row);

      await service.update(user, 1, {
        name: row.name,
        description: '',
        communeCode: '34172',
      });

      expect(logged(journalEntry)).toEqual([
        expect.objectContaining({
          details: { changed: ['communeId', 'latitude', 'longitude'] },
        }),
      ]);

      journalEntry.create.mockClear();
      await service.update(user, 1, {
        name: row.name,
        latitude: 1.5,
        longitude: 2.5,
      });
      expect(logged(journalEntry)).toEqual([
        expect.objectContaining({
          details: { changed: ['latitude', 'longitude'] },
        }),
      ]);
    });

    it('removes the new image and keeps the old one when the log line fails', async () => {
      const { service, network, journalEntry, minio } = setup();
      network.findFirst.mockResolvedValue(row);
      network.create.mockResolvedValue(row);
      network.update.mockResolvedValue(row);
      journalEntry.create.mockRejectedValue(new Error('journal down'));

      await expect(
        service.create(user, { name: 'Réseau' }, imageFile()),
      ).rejects.toThrow('journal down');
      await expect(
        service.update(user, 1, { name: 'Nouveau' }, imageFile()),
      ).rejects.toThrow('journal down');

      expect(minio.remove.mock.calls).toEqual([['new.png'], ['new.png']]);
    });

    it('writes nothing when no field changes', async () => {
      const { service, network, journalEntry } = setup();
      network.findFirst.mockResolvedValue(row);
      network.update.mockResolvedValue(row);

      await service.update(user, 1, { name: row.name, visible: true });

      expect(journalEntry.create).not.toHaveBeenCalled();
    });

    it('writes nothing when the change is refused or fails', async () => {
      const { service, network, journalEntry, permissions } = setup();
      network.findFirst.mockResolvedValue(row);
      network.update.mockRejectedValue(prismaError('P2002'));
      await expect(
        service.update(user, 1, { name: 'Pris' }),
      ).rejects.toMatchObject({ status: 409 });

      permissions.assertNetwork.mockRejectedValue(new Error('403'));
      await expect(service.update(user, 1, { name: 'x' })).rejects.toThrow();
      await expect(service.delete(user, 1)).rejects.toThrow();

      network.findFirst.mockResolvedValue(null);
      await expect(service.update(user, 2, { name: 'x' })).rejects.toThrow(
        NotFoundException,
      );
      expect(journalEntry.create).not.toHaveBeenCalled();
    });

    it('writes NETWORK_DELETED, but nothing when the delete is refused with 409', async () => {
      const { service, network, journalEntry } = setup();
      network.findFirst.mockResolvedValue(row);
      network.delete.mockResolvedValue(row);

      await service.delete(user, 1);
      expect(logged(journalEntry)).toEqual([
        expect.objectContaining({ action: 'NETWORK_DELETED', targetId: 1 }),
      ]);

      journalEntry.create.mockClear();
      network.delete.mockRejectedValue(prismaError('P2003'));
      await expect(service.delete(user, 1)).rejects.toMatchObject({
        status: 409,
      });
      expect(journalEntry.create).not.toHaveBeenCalled();
    });
  });

  describe('delete', () => {
    it('deletes the row, then its image', async () => {
      const { service, network, minio } = setup();
      network.findFirst.mockResolvedValue(row);
      network.delete.mockResolvedValue(row);

      await service.delete(user, 1);

      expect(network.delete).toHaveBeenCalledWith({ where: { id: 1 } });
      expect(minio.remove).toHaveBeenCalledWith('old.png');
    });

    it('answers 409 NETWORK_NOT_EMPTY and keeps the image while deliveries refer to the network', async () => {
      const { service, network, minio } = setup();
      network.findFirst.mockResolvedValue(row);
      network.delete.mockRejectedValue(prismaError('P2003'));

      await expect(service.delete(user, 1)).rejects.toMatchObject({
        status: 409,
        response: { code: 'NETWORK_NOT_EMPTY' },
      });
      expect(minio.remove).not.toHaveBeenCalled();
    });

    it('returns 404 for an unknown id', async () => {
      const { service, network, minio } = setup();
      network.findFirst.mockResolvedValue(null);

      await expect(service.delete(user, 42)).rejects.toThrow(NotFoundException);
      expect(minio.remove).not.toHaveBeenCalled();
    });

    it('returns 404 when the row disappears between the check and the delete', async () => {
      const { service, network, minio } = setup();
      network.findFirst.mockResolvedValue(row);
      network.delete.mockRejectedValue(prismaError('P2025'));

      await expect(service.delete(user, 1)).rejects.toThrow(NotFoundException);
      expect(minio.remove).not.toHaveBeenCalled();
    });

    it('still succeeds when the image removal fails', async () => {
      const { service, network, minio } = setup();
      network.findFirst.mockResolvedValue(row);
      network.delete.mockResolvedValue(row);
      minio.remove.mockRejectedValue(new Error('minio down'));
      const log = jest.spyOn(Logger.prototype, 'error').mockImplementation();

      await expect(service.delete(user, 1)).resolves.toBeUndefined();
      expect(log).toHaveBeenCalled();
    });
  });
});
