import PDFDocument from 'pdfkit';
import type { CrosstabDto } from './dto/crosstab.dto';
import type { PurchaseSummaryDto } from './dto/summary.dto';

const MARGIN = 40;
const LINE = 16;
const CARD_LINES = 40;
// pdfkit cuts the text with « … » only when it has a height: 14 pt is one line, never two.

/** 1250 → « 12,50 € ». */
export const money = (cents: number): string =>
  `${(cents / 100).toFixed(2).replace('.', ',')} €`;

/** « 1.500 » → « 1,5 » (3 digits, no useless zero). */
const decimal = (text: string): string =>
  String(Number(text)).replace('.', ',');

function render(
  draw: (doc: PDFKit.PDFDocument) => void,
  layout: 'portrait' | 'landscape' = 'portrait',
): Promise<Buffer> {
  const doc = new PDFDocument({ size: 'A4', margin: MARGIN, layout });
  const chunks: Buffer[] = [];
  return new Promise((resolve, reject) => {
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    draw(doc);
    doc.end();
  });
}

/** A table: the first column is left, the others right. Starts a page when the row does not fit. */
function table(
  doc: PDFKit.PDFDocument,
  heads: string[],
  rows: string[][],
  widths: number[],
): void {
  const row = (cells: string[], bold: boolean) => {
    if (doc.y + LINE > doc.page.height - MARGIN) {
      doc.addPage();
      // The head again, so that every page can be read alone.
      if (!bold) row(heads, true);
    }
    const y = doc.y;
    let x = MARGIN;
    doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(10);
    cells.forEach((cell, i) => {
      doc.text(cell, x, y, {
        width: widths[i],
        align: i === 0 ? 'left' : 'right',
        lineBreak: false,
        height: 14,
        ellipsis: true,
      });
      x += widths[i];
    });
    doc.y = y + LINE;
  };
  row(heads, true);
  rows.forEach((cells) => row(cells, false));
}

/** G11, PDF table: totals by product, then by buyer. Products and buyers with no purchase are left out. */
export function summaryPdf(
  name: string,
  summary: PurchaseSummaryDto,
  empty = false,
): Promise<Buffer> {
  return render((doc) => {
    doc.font('Helvetica-Bold').fontSize(16).text(name, MARGIN, MARGIN);
    doc.moveDown(0.5);
    doc.font('Helvetica').fontSize(11).text('Récapitulatif par produit');
    doc.moveDown(0.5);
    table(
      doc,
      ['Produit', 'Prix', 'Quantité', 'Cartons', 'Poids (kg)', 'Montant'],
      [
        ...summary.products
          .filter((p) => empty || Number(p.quantity) > 0)
          .map((p) => [
            p.name,
            money(p.priceCents),
            `${decimal(p.quantity)} ${p.unit}`,
            p.packages === null ? '' : String(p.packages),
            p.weightKg === null ? '' : decimal(p.weightKg),
            money(p.amountCents),
          ]),
        [
          'Total',
          '',
          '',
          '',
          decimal(summary.totals.weightKg),
          money(summary.totals.amountCents),
        ],
      ],
      [175, 65, 100, 55, 65, 55],
    );
    doc.moveDown(1);
    doc
      .font('Helvetica')
      .fontSize(11)
      .text('Récapitulatif par acheteur', MARGIN);
    doc.moveDown(0.5);
    table(
      doc,
      ['Acheteur', 'Poids (kg)', 'Montant'],
      summary.buyers
        .filter((b) => empty || b.lines.length > 0)
        .map((b) => [
          `${b.firstName} ${b.lastName}`,
          decimal(b.weightKg),
          money(b.amountCents),
        ]),
      [315, 100, 100],
    );
  });
}

/** G11, PDF cards to print: one card per buyer, with the lines of their purchase and the total. */
export function cardsPdf(
  name: string,
  summary: PurchaseSummaryDto,
  empty = false,
): Promise<Buffer> {
  const products = new Map(summary.products.map((p) => [p.productId, p]));
  const width = 595.28 - 2 * MARGIN;
  return render((doc) => {
    const buyers = summary.buyers.filter((b) => empty || b.lines.length > 0);
    // A card holds 40 lines at most (it must fit on a page): a longer purchase goes on a second card.
    const cards = buyers.flatMap((b) => {
      const parts = Math.max(1, Math.ceil(b.lines.length / CARD_LINES));
      return Array.from({ length: parts }, (_, i) => ({
        b,
        lines: b.lines.slice(i * CARD_LINES, (i + 1) * CARD_LINES),
        title: `${b.firstName} ${b.lastName}${parts > 1 ? ` (${i + 1}/${parts})` : ''}`,
        last: i === parts - 1,
      }));
    });
    cards.forEach(({ b, lines, title, last }) => {
      const height = (lines.length + (last ? 3 : 2)) * LINE + 12;
      if (doc.y + height > doc.page.height - MARGIN) doc.addPage();
      const top = doc.y;
      doc.rect(MARGIN, top, width, height).stroke();
      doc.font('Helvetica-Bold').fontSize(12);
      doc.text(title, MARGIN + 8, top + 6, {
        width: width - 16,
        lineBreak: false,
        height: 14,
        ellipsis: true,
      });
      doc.font('Helvetica').fontSize(9).fillColor('#444444');
      doc.text(name, MARGIN + 8, top + 6 + LINE, {
        width: width - 16,
        lineBreak: false,
        height: 14,
        ellipsis: true,
      });
      doc.fillColor('black').fontSize(10);
      lines.forEach((l, i) => {
        const p = products.get(l.productId);
        const y = top + 6 + (i + 2) * LINE;
        // The name is cut if it is long; the quantity has a column of its own, so it is always readable.
        doc.text(p?.name ?? '', MARGIN + 8, y, {
          width: width - 200,
          lineBreak: false,
          height: 14,
          ellipsis: true,
        });
        doc.text(
          `${decimal(l.quantity)} ${p?.unit ?? ''}`,
          MARGIN + width - 190,
          y,
          {
            width: 100,
            align: 'right',
            lineBreak: false,
            height: 14,
            ellipsis: true,
          },
        );
        doc.text(money(l.amountCents), MARGIN + width - 90, y, {
          width: 82,
          align: 'right',
          lineBreak: false,
          height: 14,
        });
      });
      if (last) {
        doc.font('Helvetica-Bold');
        const y = top + 6 + (lines.length + 2) * LINE;
        doc.text(`Total (${decimal(b.weightKg)} kg)`, MARGIN + 8, y, {
          width: width - 100,
          lineBreak: false,
          height: 14,
        });
        doc.text(money(b.amountCents), MARGIN + width - 90, y, {
          width: 82,
          align: 'right',
          lineBreak: false,
          height: 14,
        });
      }
      doc.y = top + height + 10;
    });
    if (!buyers.length) doc.text('Aucun achat.', MARGIN, MARGIN);
  });
}

/** G12, PDF: the buyers in rows, the deliveries of the page in columns (named in a legend under the title). */
export function crosstabPdf(name: string, data: CrosstabDto): Promise<Buffer> {
  const amount = (cents: number | null) =>
    cents === null ? '' : (cents / 100).toFixed(2).replace('.', ',');
  // Landscape A4: 10 columns of 53 pt hold « 1000,00 ».
  const wide = 841.89 - 2 * MARGIN;
  const room = wide - 160 - 70;
  const each = data.deliveries.length ? room / data.deliveries.length : room;
  const widths = [160, ...data.deliveries.map(() => each), 70];
  return render((doc) => {
    doc.font('Helvetica-Bold').fontSize(16).text(name, MARGIN, MARGIN);
    doc.moveDown(0.5).font('Helvetica').fontSize(9);
    for (const d of data.deliveries)
      doc.text(`n° ${d.id} : ${d.name}`, MARGIN, doc.y, {
        width: wide,
        height: 12,
        ellipsis: true,
      });
    doc.text(
      `Montants en euros. Commandes affichées : ${data.deliveries.length} sur ${data.total}.`,
      MARGIN,
      doc.y,
      { width: wide },
    );
    doc.moveDown(0.5);
    table(
      doc,
      ['Acheteur', ...data.deliveries.map((d) => `n° ${d.id}`), 'Total'],
      [
        ...data.buyers.map((b) => [
          `${b.firstName} ${b.lastName}`,
          ...b.amounts.map(amount),
          amount(b.totalCents),
        ]),
        [
          'Total',
          ...data.totals.amounts.map(amount),
          amount(data.totals.totalCents),
        ],
      ],
      widths,
    );
  }, 'landscape');
}
