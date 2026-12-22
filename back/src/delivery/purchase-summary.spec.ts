import type { PurchaseGridDto } from './dto/purchase.dto';
import { summarize } from './purchase-summary';

const product = (
  id: number,
  priceCents: number,
  extra: Partial<PurchaseGridDto['products'][number]> = {},
) => ({
  id,
  name: `P${id}`,
  priceCents,
  unit: 'kg',
  packageQuantity: null,
  quota: null,
  quantum: '1.000',
  unitWeight: null,
  description: '',
  imageUrl: null,
  position: id,
  remaining: null,
  ...extra,
});

const user = (id: number, subgroupId: number | null = null) => ({
  id,
  firstName: `F${id}`,
  lastName: `L${id}`,
  subgroupId,
});

describe('summarize (G11)', () => {
  it('totals by product and by buyer, with cartons and weights', () => {
    const grid: PurchaseGridDto = {
      users: [user(1), user(2, 4), user(3)],
      products: [
        product(10, 250, { packageQuantity: '6.000', unitWeight: '0.500' }),
        product(11, 199),
        product(12, 100),
      ],
      quantities: [
        { userId: 1, productId: 10, quantity: '4.000' },
        { userId: 2, productId: 10, quantity: '3.000' },
        { userId: 2, productId: 11, quantity: '1.500' },
      ],
    };
    const res = summarize(grid);
    expect(res.products).toEqual([
      // 7 units, 6 per carton: 2 cartons; 7 × 0.5 kg; 7 × 2.50 €.
      expect.objectContaining({
        productId: 10,
        quantity: '7.000',
        packages: 2,
        weightKg: '3.500',
        amountCents: 1750,
      }),
      // 1.5 × 1.99 € = 2.985 € → 299 cents (half up); no carton, no weight.
      expect.objectContaining({
        productId: 11,
        quantity: '1.500',
        packages: null,
        weightKg: null,
        amountCents: 299,
      }),
      expect.objectContaining({
        productId: 12,
        quantity: '0.000',
        packages: null,
        amountCents: 0,
      }),
    ]);
    expect(
      res.buyers.map((b) => [b.userId, b.amountCents, b.weightKg]),
    ).toEqual([
      [1, 1000, '2.000'],
      [2, 1049, '1.500'],
      [3, 0, '0.000'],
    ]);
    expect(res.buyers[1].lines).toEqual([
      { productId: 10, quantity: '3.000', amountCents: 750 },
      { productId: 11, quantity: '1.500', amountCents: 299 },
    ]);
    expect(res.buyers[2].lines).toEqual([]);
    expect(res.totals).toEqual({ weightKg: '3.500', amountCents: 2049 });
  });

  it('gives 0 cartons for nothing ordered and ignores a purchase of someone outside the grid', () => {
    const res = summarize({
      users: [user(1)],
      products: [product(10, 100, { packageQuantity: '12.000' })],
      quantities: [{ userId: 9, productId: 10, quantity: '5.000' }],
    });
    expect(res.products[0]).toMatchObject({ quantity: '0.000', packages: 0 });
    expect(res.totals).toEqual({ weightKg: '0.000', amountCents: 0 });
  });

  it('adds the rounded lines, so the totals by product and by buyer are equal', () => {
    // Two buyers of 0.5 at 1.99 €: 100 cents each (0.995 rounded up), not 199 for the product.
    const res = summarize({
      users: [user(1), user(2)],
      products: [product(10, 199, { unitWeight: '0.001' })],
      quantities: [
        { userId: 1, productId: 10, quantity: '0.500' },
        { userId: 2, productId: 10, quantity: '0.500' },
      ],
    });
    expect(res.products[0].amountCents).toBe(200);
    expect(res.products[0].weightKg).toBe('0.002');
    expect(res.totals).toEqual({ weightKg: '0.002', amountCents: 200 });
    expect(res.buyers.map((b) => b.amountCents)).toEqual([100, 100]);
  });

  it('puts the lines in the order of the products, and counts an exact carton once', () => {
    const res = summarize({
      users: [user(1)],
      products: [
        product(10, 100, { packageQuantity: '6.000' }),
        product(11, 100, { packageQuantity: '0.000', unitWeight: '0.000' }),
      ],
      quantities: [
        { userId: 1, productId: 11, quantity: '2.000' },
        { userId: 1, productId: 10, quantity: '6.000' },
      ],
    });
    expect(res.buyers[0].lines.map((l) => l.productId)).toEqual([10, 11]);
    expect(res.products[0].packages).toBe(1);
    expect(res.products[1]).toMatchObject({
      packages: null,
      weightKg: '0.000',
    });
  });
});
