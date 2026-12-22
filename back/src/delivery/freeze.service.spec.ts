import { FreezeService, msUntilNextRun } from './freeze.service';

const HOUR = 60 * 60 * 1000;

describe('msUntilNextRun (00:10 Paris)', () => {
  it('waits for tonight when it is before 00:10', () => {
    // 22 Dec 2026, 23:05 UTC = 00:05 on 23 Dec in Paris (winter, UTC+1).
    expect(msUntilNextRun(new Date('2026-12-22T23:05:00Z'))).toBe(5 * 60_000);
  });

  it('waits for the next night when it is after 00:10', () => {
    // 08:00 in Paris: 16 h 10 min left.
    expect(msUntilNextRun(new Date('2026-12-22T07:00:00Z'))).toBe(
      16 * HOUR + 10 * 60_000,
    );
  });

  it('uses the summer offset', () => {
    // 1 Jul 2027, 22:10 UTC = 00:10 on 2 Jul in Paris (UTC+2): a full day to wait.
    expect(msUntilNextRun(new Date('2027-07-01T22:10:00Z'))).toBe(24 * HOUR);
  });
});

describe('FreezeService.freezeDue', () => {
  function setup(due: number[], stillOpen = true) {
    const tx = {
      delivery: {
        findMany: jest.fn().mockResolvedValue(due.map((id) => ({ id }))),
        updateMany: jest.fn().mockResolvedValue({ count: stillOpen ? 1 : 0 }),
      },
      journalEntry: { create: jest.fn().mockResolvedValue({}) },
    };
    const prisma = {
      $transaction: jest.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
    };
    const service = new FreezeService(prisma as never);
    return { tx, prisma, service };
  }

  it('freezes the open orders whose date is before today in Paris, and journals each one', async () => {
    const { tx, service } = setup([4, 9]);
    // 00:30 on 23 Dec in Paris: today is the 23rd, so a freeze date of the 22nd is past.
    const frozen = await service.freezeDue(new Date('2026-12-22T23:30:00Z'));
    expect(frozen).toBe(2);
    expect(tx.delivery.findMany).toHaveBeenCalledWith({
      where: { state: 'OPEN', freezeDate: { lt: new Date('2026-12-23') } },
      select: { id: true },
    });
    expect(tx.delivery.updateMany).toHaveBeenCalledWith({
      where: {
        id: 4,
        state: 'OPEN',
        freezeDate: { lt: new Date('2026-12-23') },
      },
      data: { state: 'FROZEN' },
    });
    expect(tx.journalEntry.create).toHaveBeenCalledTimes(2);
    expect(tx.journalEntry.create).toHaveBeenCalledWith({
      data: {
        action: 'DELIVERY_STATE_CHANGED',
        targetType: 'Delivery',
        targetId: 9,
        details: { from: 'OPEN', to: 'FROZEN', auto: true },
      },
    });
  });

  it('does nothing, and writes nothing, when no order is due', async () => {
    const { tx, service } = setup([]);
    expect(await service.freezeDue()).toBe(0);
    expect(tx.journalEntry.create).not.toHaveBeenCalled();
  });

  it('skips an order that left the open state meanwhile', async () => {
    const { tx, service } = setup([4], false);
    expect(await service.freezeDue()).toBe(0);
    expect(tx.journalEntry.create).not.toHaveBeenCalled();
  });

  it('logs a failure and does not throw', async () => {
    const { prisma, service } = setup([]);
    prisma.$transaction.mockRejectedValue(new Error('db down'));
    jest
      .spyOn(
        (service as unknown as { logger: { error: () => void } }).logger,
        'error',
      )
      .mockImplementation(() => undefined);
    expect(await service.freezeDue()).toBe(0);
  });
});
