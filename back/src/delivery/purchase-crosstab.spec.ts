import { ForbiddenException } from '@nestjs/common';
import type { AuthUser } from '../auth/auth.types';
import type { DeliveryService } from './delivery.service';
import type { PurchaseSummaryDto } from './dto/summary.dto';
import { PurchaseService } from './purchase.service';
import { crosstabPdf } from './summary-pdf';

const user = { id: 7, globalRole: 'NONE' } as AuthUser;
const buyer = (id: number, last: string, cents: number, lines = 1) => ({
  userId: id,
  firstName: 'P',
  lastName: last,
  subgroupId: null,
  weightKg: '0.000',
  amountCents: cents,
  lines: Array.from({ length: lines }, () => ({
    productId: 1,
    quantity: '1.000',
    amountCents: cents,
  })),
});
const summary = (cents: number, buyers: PurchaseSummaryDto['buyers']) =>
  ({
    products: [],
    buyers,
    totals: { weightKg: '0.000', amountCents: cents },
  }) as PurchaseSummaryDto;

describe('PurchaseService.crosstab (G12)', () => {
  const items = [
    { id: 6, name: 'Février', state: 'OPEN' },
    { id: 5, name: 'Janvier', state: 'FROZEN' },
  ];
  const make = (read: (id: number) => PurchaseSummaryDto) => {
    const deliveries = {
      list: jest.fn().mockResolvedValue({ items, total: 12, pageSize: 10 }),
    };
    const service = new PurchaseService(
      {} as never,
      deliveries as unknown as DeliveryService,
      {} as never,
    );
    jest
      .spyOn(service, 'summaryExport')
      .mockImplementation((_u, id) =>
        Promise.resolve({ name: String(id), summary: read(id) }),
      );
    return service;
  };

  it('puts one amount per delivery on each buyer, by name, with the totals', async () => {
    const service = make((id) =>
      id === 6
        ? summary(300, [
            buyer(2, 'Zola', 100),
            buyer(1, 'Arnaud', 200),
            buyer(3, 'Nul', 0, 0),
          ])
        : summary(150, [buyer(1, 'Arnaud', 150)]),
    );
    const data = await service.crosstab(user, 2, {});
    expect(data.deliveries.map((d) => d.id)).toEqual([6, 5]);
    expect([data.total, data.pageSize]).toEqual([12, 10]);
    expect(
      data.buyers.map((b) => [b.lastName, b.amounts, b.totalCents]),
    ).toEqual([
      ['Arnaud', [200, 150], 350],
      ['Zola', [100, null], 100],
    ]);
    expect(data.totals).toEqual({ amounts: [300, 150], totalCents: 450 });
  });

  it('leaves out a delivery that the caller may not read, and answers 403 if none', async () => {
    const some = make(() => summary(0, []));
    jest.spyOn(some, 'summaryExport').mockImplementation((_u, id) =>
      id === 6
        ? Promise.reject(new ForbiddenException())
        : Promise.resolve({
            name: 'x',
            summary: summary(100, [buyer(1, 'Arnaud', 100)]),
          }),
    );
    const data = await some.crosstab(user, 2, {});
    expect(data.deliveries.map((d) => d.id)).toEqual([5]);
    expect(data.buyers[0].amounts).toEqual([100]);

    const none = make(() => summary(0, []));
    jest
      .spyOn(none, 'summaryExport')
      .mockRejectedValue(new ForbiddenException());
    await expect(none.crosstab(user, 2, {})).rejects.toMatchObject({
      status: 403,
    });
  });

  it('gives a PDF', async () => {
    const service = make(() => summary(100, [buyer(1, 'Arnaud', 100)]));
    const pdf = await crosstabPdf(
      'Réseau 2',
      await service.crosstab(user, 2, {}),
    );
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
  });
});
