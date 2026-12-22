import { Prisma } from '../../generated/prisma/client';
import { fitQuantity, reduceToQuota, roundDown } from './purchase-quota';

const d = (value: string) => new Prisma.Decimal(value);
const text = (value: Prisma.Decimal) => value.toFixed(3);

describe('purchase quota (C7)', () => {
  it('rounds down to the quantum', () => {
    expect(text(roundDown(d('2.3'), d('0.5')))).toBe('2.000');
    expect(text(roundDown(d('0.4'), d('0.5')))).toBe('0.000');
    expect(text(roundDown(d('-1'), d('1')))).toBe('0.000');
  });

  it('keeps the whole demand with no quota or enough room', () => {
    expect(text(fitQuantity(d('4'), null, d('1')))).toBe('4.000');
    expect(text(fitQuantity(d('4'), d('4'), d('1')))).toBe('4.000');
  });

  it('keeps the room, rounded down to the quantum, when the demand is bigger', () => {
    expect(text(fitQuantity(d('4'), d('2.7'), d('0.5')))).toBe('2.500');
    expect(text(fitQuantity(d('4'), d('0.3'), d('0.5')))).toBe('0.000');
    expect(text(fitQuantity(d('4'), d('-2'), d('1')))).toBe('0.000');
  });

  it('reduces the most recent purchases first, then removes them, when the quota goes down', () => {
    const purchases = [
      { id: 3, userId: 30, quantity: d('3') },
      { id: 2, userId: 20, quantity: d('2') },
      { id: 1, userId: 10, quantity: d('4') },
    ];
    // 9 ordered, quota 6: the newest (3) is removed.
    expect(
      reduceToQuota(purchases, d('6'), d('1')).map((c) => [c.id, text(c.to)]),
    ).toEqual([[3, '0.000']]);
    // quota 4: the two newest are removed, the oldest (4) fits.
    expect(
      reduceToQuota(purchases, d('4'), d('1')).map((c) => [c.id, text(c.to)]),
    ).toEqual([
      [3, '0.000'],
      [2, '0.000'],
    ]);
    // quota 5: 3 removed (excess 4 -> 1), then 2 goes from 2 to 1.
    expect(
      reduceToQuota(purchases, d('5'), d('1')).map((c) => [c.id, text(c.to)]),
    ).toEqual([
      [3, '0.000'],
      [2, '1.000'],
    ]);
  });

  it('changes nothing when the total fits', () => {
    expect(
      reduceToQuota([{ id: 1, userId: 1, quantity: d('4') }], d('4'), d('1')),
    ).toEqual([]);
  });
});
