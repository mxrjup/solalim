import { Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { JournalService } from './journal.service';

describe('JournalService purge', () => {
  const deleteMany = jest.fn();
  const service = new JournalService({
    journalEntry: { deleteMany },
  } as unknown as PrismaService);

  beforeEach(() => {
    deleteMany.mockReset().mockResolvedValue({ count: 0 });
    jest.useFakeTimers();
  });
  afterEach(() => {
    service.onModuleDestroy();
    jest.useRealTimers();
  });

  it('deletes the entries older than 12 months', async () => {
    await service.purge(new Date('2027-02-12T10:00:00.000Z'));
    expect(deleteMany).toHaveBeenCalledWith({
      where: { createdAt: { lt: new Date('2026-02-12T10:00:00.000Z') } },
    });
  });

  it('runs at start, then once a day', () => {
    service.onModuleInit();
    expect(deleteMany).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(24 * 60 * 60 * 1000);
    expect(deleteMany).toHaveBeenCalledTimes(2);
    service.onModuleDestroy();
    jest.advanceTimersByTime(24 * 60 * 60 * 1000);
    expect(deleteMany).toHaveBeenCalledTimes(2);
  });

  it('logs a failure and does not throw', async () => {
    const error = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    deleteMany.mockRejectedValue(new Error('database down'));
    await expect(service.purge()).resolves.toBeUndefined();
    expect(error).toHaveBeenCalledWith(
      'Journal purge failed',
      expect.any(Error),
    );
    error.mockRestore();
  });
});
