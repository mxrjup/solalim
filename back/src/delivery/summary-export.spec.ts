import { strFromU8, unzipSync, unzlibSync } from 'fflate';
import type { PurchaseSummaryDto } from './dto/summary.dto';
import { money } from './money';
import { cardsPdf, summaryPdf } from './summary-pdf';
import { summaryXlsx } from './summary-xlsx';

const summary: PurchaseSummaryDto = {
  products: [
    {
      productId: 1,
      name: 'Miel & fleurs',
      unit: 'pot',
      priceCents: 333,
      quantity: '4.500',
      packages: 1,
      weightKg: '2.250',
      amountCents: 1500,
    },
    {
      productId: 2,
      name: 'Œufs',
      unit: 'boîte',
      priceCents: 250,
      quantity: '0.000',
      packages: null,
      weightKg: null,
      amountCents: 0,
    },
  ],
  buyers: [
    {
      userId: 10,
      firstName: 'Zoé',
      lastName: 'Aubry',
      subgroupId: null,
      weightKg: '0.750',
      amountCents: 500,
      lines: [{ productId: 1, quantity: '1.500', amountCents: 500 }],
    },
    {
      userId: 11,
      firstName: 'Léo',
      lastName: 'Bard',
      subgroupId: null,
      weightKg: '1.500',
      amountCents: 1000,
      lines: [{ productId: 1, quantity: '3.000', amountCents: 1000 }],
    },
    {
      userId: 12,
      firstName: 'Sans',
      lastName: 'Achat',
      subgroupId: null,
      weightKg: '0.000',
      amountCents: 0,
      lines: [],
    },
  ],
  totals: { weightKg: '2.250', amountCents: 1500 },
};

/** The text of a PDF made by pdfkit: the Flate streams, then the hex strings of the `TJ` operators (WinAnsi). */
const pdfText = (pdf: Buffer): string => {
  const raw = pdf.toString('latin1');
  const parts: string[] = [];
  for (const m of raw.matchAll(/stream\r?\n/g)) {
    const start = m.index + m[0].length;
    try {
      const content = strFromU8(
        unzlibSync(pdf.subarray(start, raw.indexOf('endstream', start))),
        true,
      );
      for (const t of content.matchAll(/<([0-9a-f]+)>/g))
        parts.push(Buffer.from(t[1], 'hex').toString('latin1'));
    } catch {
      // Not a Flate stream (a font, for instance).
    }
  }
  return parts.join('|');
};

describe('summaryXlsx', () => {
  const sheet = () =>
    strFromU8(
      unzipSync(summaryXlsx('Commande <1>', summary))[
        'xl/worksheets/sheet1.xml'
      ],
    );

  it('lists the products and the buyers with a purchase, as formulas with their result', () => {
    const xml = sheet();
    expect(xml).toContain('Commande &lt;1&gt;');
    expect(xml).toContain('Miel &amp; fleurs');
    expect(xml).not.toContain('Œufs');
    expect(xml).not.toContain('Sans Achat');
    // Two buyers in D and E, quantity in F, amount in I.
    expect(xml).toContain('<f>SUM(D2:E2)</f><v>4.5</v>');
    expect(xml).toContain('<f>SUMPRODUCT(ROUND($B2*D2:E2,2))</f><v>15</v>');
    expect(xml).toContain(
      '<f>SUMPRODUCT(ROUND($B$2:$B$2*D$2:D$2,2))</f><v>5</v>',
    );
    expect(xml).toContain('<f>SUM(I2:I2)</f><v>15</v>');
  });

  it('drops the characters XML cannot hold, and keeps an emoji', () => {
    const odd: PurchaseSummaryDto = {
      ...summary,
      products: [{ ...summary.products[0], name: 'A\uFFFEB\uD800C😀\u0001D' }],
    };
    const xml = strFromU8(
      unzipSync(summaryXlsx('Odd', odd))['xl/worksheets/sheet1.xml'],
    );
    expect(xml).toContain('>ABC😀D</t>');
  });

  it('keeps the products and buyers with no purchase when asked', () => {
    const xml = strFromU8(
      unzipSync(summaryXlsx('Tout', summary, true))['xl/worksheets/sheet1.xml'],
    );
    expect(xml).toContain('Œufs');
    expect(xml).toContain('Sans Achat');
  });

  it('writes plain values, without formula, when nobody bought anything', () => {
    const empty: PurchaseSummaryDto = {
      ...summary,
      buyers: summary.buyers.map((b) => ({ ...b, lines: [], amountCents: 0 })),
      totals: { weightKg: '0.000', amountCents: 0 },
    };
    const xml = strFromU8(
      unzipSync(summaryXlsx('Vide', empty))['xl/worksheets/sheet1.xml'],
    );
    expect(xml).not.toContain('<f>');
  });
});

describe('PDF exports', () => {
  it('gives a PDF file for the table and for the cards', async () => {
    for (const make of [summaryPdf, cardsPdf]) {
      const pdf = await make('Commande', summary);
      expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
      expect(pdf.length).toBeGreaterThan(500);
    }
  });

  it('puts a long purchase on several cards, none over a page', async () => {
    const lines = Array.from({ length: 100 }, (_, i) => ({
      productId: 1,
      quantity: '1.000',
      amountCents: 100 + i,
    }));
    const long: PurchaseSummaryDto = {
      ...summary,
      buyers: [{ ...summary.buyers[0], lines }],
    };
    const pdf = (await cardsPdf('Commande', long)).toString('latin1');
    // 3 cards (40 + 40 + 20 lines), one per page or two.
    expect((pdf.match(/\/Type \/Page\b/g) ?? []).length).toBeGreaterThanOrEqual(
      3,
    );
  });

  it('keeps the quantity readable on a card when the name is very long', async () => {
    const name = 'Panier de légumes de saison bio '.repeat(4).slice(0, 100);
    const long: PurchaseSummaryDto = {
      ...summary,
      products: [{ ...summary.products[0], name }],
      buyers: [
        {
          ...summary.buyers[0],
          lines: [{ productId: 1, quantity: '3.000', amountCents: 300 }],
        },
      ],
    };
    const text = pdfText(await cardsPdf('Commande', long));
    expect(text).toContain('3 pot');
    expect(text).toContain('3,00');
  });

  it('lists the empty products and buyers in the PDF when asked', async () => {
    expect(pdfText(await summaryPdf('C', summary))).not.toContain('Sans Achat');
    expect(pdfText(await summaryPdf('C', summary, true))).toContain(
      'Sans Achat',
    );
  });

  it('writes the euro with a comma', () => {
    expect(money(1250)).toBe('12,50 €');
    expect(money(5)).toBe('0,05 €');
  });
});
