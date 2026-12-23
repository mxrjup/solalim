import { Test } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service';
import {
  ImagePurgeService,
  MAX_PER_RUN,
  MIN_AGE_MS,
} from './image-purge.service';
import { MinioService } from './minio.service';

const NOW = new Date('2026-12-22T12:00:00Z');
const ago = (ms: number) => new Date(NOW.getTime() - ms);
/** The three keys the database cites in these tests, as the bucket holds them. */
const citedObjects = () =>
  ['seed-placeholder.png', 'product.png', 'profile.png'].map((key) => ({
    key,
    lastModified: ago(MIN_AGE_MS * 10),
  }));

describe('ImagePurgeService', () => {
  const prisma = {
    network: { findMany: jest.fn(), count: jest.fn() },
    product: { findMany: jest.fn(), count: jest.fn() },
    producerProfile: { findMany: jest.fn(), count: jest.fn() },
  };
  const minio = { list: jest.fn(), remove: jest.fn() };
  let service: ImagePurgeService;

  beforeEach(async () => {
    jest.resetAllMocks();
    prisma.network.count.mockResolvedValue(0);
    prisma.product.count.mockResolvedValue(0);
    prisma.producerProfile.count.mockResolvedValue(0);
    prisma.network.findMany.mockResolvedValue([
      { imageKey: 'seed-placeholder.png' },
    ]);
    prisma.product.findMany.mockResolvedValue([{ imageKey: 'product.png' }]);
    prisma.producerProfile.findMany.mockResolvedValue([
      { imageKey: 'profile.png' },
    ]);
    const module = await Test.createTestingModule({
      providers: [
        ImagePurgeService,
        { provide: PrismaService, useValue: prisma },
        { provide: MinioService, useValue: minio },
      ],
    }).compile();
    service = module.get(ImagePurgeService);
  });

  it('removes an old image that nothing cites, and only that one', async () => {
    const old = ago(MIN_AGE_MS + 1000);
    minio.list.mockResolvedValue([
      { key: 'seed-placeholder.png', lastModified: old },
      { key: 'product.png', lastModified: old },
      { key: 'profile.png', lastModified: old },
      { key: 'orphan.png', lastModified: old },
    ]);
    expect(await service.purge(NOW)).toBe(1);
    expect(minio.remove).toHaveBeenCalledTimes(1);
    expect(minio.remove).toHaveBeenCalledWith('orphan.png');
  });

  it('never removes an image younger than 24 hours (an upload can be in progress)', async () => {
    minio.list.mockResolvedValue([
      ...citedObjects(),
      { key: 'new.png', lastModified: ago(MIN_AGE_MS - 1000) },
    ]);
    expect(await service.purge(NOW)).toBe(0);
    expect(minio.remove).not.toHaveBeenCalled();
  });

  it('goes on after a failed removal and counts only the removed ones', async () => {
    const old = ago(MIN_AGE_MS + 1000);
    minio.list.mockResolvedValue([
      ...citedObjects(),
      { key: 'a.png', lastModified: old },
      { key: 'b.png', lastModified: old },
    ]);
    minio.remove.mockRejectedValueOnce(new Error('storage down'));
    expect(await service.purge(NOW)).toBe(1);
    expect(minio.remove).toHaveBeenCalledTimes(2);
  });

  it('does not throw when the storage or the database fails', async () => {
    minio.list.mockRejectedValue(new Error('storage down'));
    await expect(service.purge(NOW)).resolves.toBe(0);
    prisma.network.findMany.mockRejectedValue(new Error('db down'));
    await expect(service.purge(NOW)).resolves.toBe(0);
    expect(minio.remove).not.toHaveBeenCalled();
  });

  it('refuses to purge when the database cites no image at all', async () => {
    prisma.network.findMany.mockResolvedValue([]);
    prisma.product.findMany.mockResolvedValue([]);
    prisma.producerProfile.findMany.mockResolvedValue([]);
    minio.list.mockResolvedValue([
      { key: 'a.png', lastModified: ago(MIN_AGE_MS * 10) },
    ]);
    expect(await service.purge(NOW)).toBe(0);
    expect(minio.remove).not.toHaveBeenCalled();
  });

  it('refuses a small bucket when the database is a fresh seed (it cites only its own image, which it uploads)', async () => {
    prisma.product.findMany.mockResolvedValue([]);
    prisma.producerProfile.findMany.mockResolvedValue([]);
    const old = ago(MIN_AGE_MS * 10);
    minio.list.mockResolvedValue(
      ['seed-placeholder.png', 'a.png', 'b.png', 'c.png'].map((key) => ({
        key,
        lastModified: old,
      })),
    );
    expect(await service.purge(NOW)).toBe(0);
    expect(minio.remove).not.toHaveBeenCalled();
  });

  it('refuses a database whose cited keys are missing from the bucket', async () => {
    const old = ago(MIN_AGE_MS * 10);
    minio.list.mockResolvedValue(
      ['a.png', 'b.png', 'c.png'].map((key) => ({ key, lastModified: old })),
    );
    expect(await service.purge(NOW)).toBe(0);
    expect(minio.remove).not.toHaveBeenCalled();
  });

  it('removes at most MAX_PER_RUN images a day, whatever the number of orphans (an old backup)', async () => {
    const old = ago(MIN_AGE_MS * 10);
    minio.list.mockResolvedValue([
      { key: 'seed-placeholder.png', lastModified: old },
      { key: 'product.png', lastModified: old },
      { key: 'profile.png', lastModified: old },
      ...Array.from({ length: 12 }, (_, i) => ({
        key: `o${i}.png`,
        lastModified: old,
      })),
    ]);
    expect(await service.purge(NOW)).toBe(MAX_PER_RUN);
    expect(minio.remove).toHaveBeenCalledTimes(MAX_PER_RUN);
    expect(minio.remove).not.toHaveBeenCalledWith('product.png');
  });

  it('keeps an image that became cited after the first read (a copied product)', async () => {
    minio.list.mockResolvedValue([
      ...citedObjects(),
      { key: 'copied.png', lastModified: ago(MIN_AGE_MS * 2) },
    ]);
    prisma.product.count.mockResolvedValue(1);
    expect(await service.purge(NOW)).toBe(0);
    expect(minio.remove).not.toHaveBeenCalled();
  });

  it('removeIfOrphan removes the key only when nothing cites it', async () => {
    prisma.network.count.mockResolvedValue(0);
    prisma.product.count.mockResolvedValue(0);
    prisma.producerProfile.count.mockResolvedValue(0);
    await service.removeIfOrphan('k.png');
    expect(minio.remove).toHaveBeenCalledWith('k.png');

    minio.remove.mockClear();
    prisma.product.count.mockResolvedValue(1);
    await service.removeIfOrphan('k.png');
    await service.removeIfOrphan(null);
    expect(minio.remove).not.toHaveBeenCalled();
  });

  it('removeIfOrphan never throws', async () => {
    prisma.network.count.mockRejectedValue(new Error('db down'));
    await expect(service.removeIfOrphan('k.png')).resolves.toBeUndefined();
  });
});
