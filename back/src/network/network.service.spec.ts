import { ConflictException, Logger, NotFoundException } from '@nestjs/common';
import { imageFile } from 'test/images';
import { Network, Prisma } from '../../generated/prisma/client';
import { MinioService } from '../minio/minio.service';
import { PrismaService } from '../prisma/prisma.service';
import { NetworkService, PAGE_SIZE } from './network.service';

const row: Network = {
  id: 1,
  name: 'Réseau',
  description: null,
  location: 'Montpellier',
  createdAt: new Date('2026-01-01'),
  updatedAt: new Date('2026-01-02'),
  imageKey: 'old.png',
};

const prismaError = (code: string) =>
  new Prisma.PrismaClientKnownRequestError('error', {
    code,
    clientVersion: 'test',
  });

function setup() {
  const network = {
    findMany: jest.fn(),
    count: jest.fn().mockResolvedValue(0),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  };
  const minio = {
    uploadImage: jest.fn().mockResolvedValue('new.png'),
    remove: jest.fn(),
    publicUrl: (key: string) => `/image/network/${key}`,
  };
  const service = new NetworkService(
    { network } as unknown as PrismaService,
    minio as unknown as MinioService,
  );
  return { service, network, minio };
}

describe('NetworkService', () => {
  describe('list', () => {
    it('returns one page with public image URLs', async () => {
      const { service, network } = setup();
      network.findMany.mockResolvedValue([row]);
      network.count.mockResolvedValue(21);

      const result = await service.list(3);

      expect(network.findMany).toHaveBeenCalledWith({
        skip: 2 * PAGE_SIZE,
        take: PAGE_SIZE,
        orderBy: { id: 'asc' },
      });
      expect(result).toEqual({
        items: [
          {
            id: 1,
            name: 'Réseau',
            description: null,
            location: 'Montpellier',
            createdAt: row.createdAt,
            updatedAt: row.updatedAt,
            imageUrl: '/image/network/old.png',
          },
        ],
        total: 21,
        pageSize: PAGE_SIZE,
      });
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

  describe('get', () => {
    it('throws NotFound for an unknown id', async () => {
      const { service, network } = setup();
      network.findUnique.mockResolvedValue(null);
      await expect(service.get(42)).rejects.toThrow(NotFoundException);
    });
  });

  describe('create', () => {
    it('uploads the image, then stores the row with its key', async () => {
      const { service, network } = setup();
      network.create.mockResolvedValue({ ...row, imageKey: 'new.png' });

      const result = await service.create(
        { name: 'Réseau', description: '', location: 'Montpellier' },
        imageFile(),
      );

      expect(network.create).toHaveBeenCalledWith({
        data: {
          name: 'Réseau',
          description: null,
          location: 'Montpellier',
          imageKey: 'new.png',
        },
      });
      expect(result.imageUrl).toBe('/image/network/new.png');
    });

    it('removes the uploaded image and returns 409 when the name is taken', async () => {
      const { service, network, minio } = setup();
      network.create.mockRejectedValue(prismaError('P2002'));

      await expect(
        service.create({ name: 'Réseau' }, imageFile()),
      ).rejects.toThrow(ConflictException);
      expect(minio.remove).toHaveBeenCalledWith('new.png');
    });

    it('does not write the row when the upload fails', async () => {
      const { service, network, minio } = setup();
      minio.uploadImage.mockRejectedValue(new Error('minio down'));

      await expect(
        service.create({ name: 'Réseau' }, imageFile()),
      ).rejects.toThrow('minio down');
      expect(network.create).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('leaves the image column alone when no file is sent', async () => {
      const { service, network, minio } = setup();
      network.findUnique.mockResolvedValue(row);
      network.update.mockResolvedValue(row);

      await service.update(1, { name: 'Nouveau' });

      expect(network.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: {
          name: 'Nouveau',
          description: null,
          location: null,
          imageKey: undefined,
        },
      });
      expect(minio.uploadImage).not.toHaveBeenCalled();
      expect(minio.remove).not.toHaveBeenCalled();
    });

    it('removes the old image only after the row points to the new one', async () => {
      const { service, network, minio } = setup();
      network.findUnique.mockResolvedValue(row);
      network.update.mockResolvedValue({ ...row, imageKey: 'new.png' });

      const result = await service.update(1, { name: 'Réseau' }, imageFile());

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
      network.findUnique.mockResolvedValue(row);
      network.update.mockRejectedValue(prismaError('P2002'));

      await expect(
        service.update(1, { name: 'Pris' }, imageFile()),
      ).rejects.toThrow(ConflictException);
      expect(minio.remove).toHaveBeenCalledTimes(1);
      expect(minio.remove).toHaveBeenCalledWith('new.png');
    });

    it('returns 404 and touches no image for an unknown id', async () => {
      const { service, network, minio } = setup();
      network.findUnique.mockResolvedValue(null);

      await expect(
        service.update(42, { name: 'x' }, imageFile()),
      ).rejects.toThrow(NotFoundException);
      expect(minio.uploadImage).not.toHaveBeenCalled();
      expect(minio.remove).not.toHaveBeenCalled();
    });
  });

  describe('delete', () => {
    it('deletes the row, then its image', async () => {
      const { service, network, minio } = setup();
      network.delete.mockResolvedValue(row);

      await service.delete(1);

      expect(network.delete).toHaveBeenCalledWith({ where: { id: 1 } });
      expect(minio.remove).toHaveBeenCalledWith('old.png');
    });

    it('returns 404 for an unknown id', async () => {
      const { service, network, minio } = setup();
      network.delete.mockRejectedValue(prismaError('P2025'));

      await expect(service.delete(42)).rejects.toThrow(NotFoundException);
      expect(minio.remove).not.toHaveBeenCalled();
    });

    it('still succeeds when the image removal fails', async () => {
      const { service, network, minio } = setup();
      network.delete.mockResolvedValue(row);
      minio.remove.mockRejectedValue(new Error('minio down'));
      const log = jest.spyOn(Logger.prototype, 'error').mockImplementation();

      await expect(service.delete(1)).resolves.toBeUndefined();
      expect(log).toHaveBeenCalled();
    });
  });
});
