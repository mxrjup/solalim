import { strToU8, zipSync } from 'fflate';
import type { PurchaseSummaryDto } from './dto/summary.dto';

/** Escapes the text and drops the characters that XML 1.0 forbids. */
const escape = (text: string): string =>
  [...text]
    .filter((c) => {
      const code = c.codePointAt(0)!;
      // Lone surrogates and U+FFFE, U+FFFF are forbidden too (a full pair is one character here).
      return (
        (code >= 32 || code === 9 || code === 10 || code === 13) &&
        !(code >= 0xd800 && code <= 0xdfff) &&
        code !== 0xfffe &&
        code !== 0xffff
      );
    })
    .join('')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** 0 → « A », 26 → « AA ». */
const column = (index: number): string => {
  let name = '';
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26))
    name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  return name;
};

/** « 1.500 » → 1.5: the file holds numbers, not text. */
const num = (text: string): number => Number(text);
const euros = (cents: number): number => cents / 100;

type Style = 1;
type Cell =
  | { text: string; bold?: boolean }
  | { value: number; style?: Style }
  | { formula: string; value: number; style?: Style };

const cellXml = (ref: string, cell: Cell | undefined): string => {
  if (!cell) return '';
  if ('text' in cell)
    return `<c r="${ref}"${cell.bold ? ' s="2"' : ''} t="inlineStr"><is><t xml:space="preserve">${escape(cell.text)}</t></is></c>`;
  const style = cell.style ? ` s="${cell.style}"` : '';
  if ('formula' in cell)
    return `<c r="${ref}"${style}><f>${escape(cell.formula)}</f><v>${cell.value}</v></c>`;
  return `<c r="${ref}"${style}><v>${cell.value}</v></c>`;
};

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL =
  'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PKG = 'http://schemas.openxmlformats.org/package/2006/relationships';
const SHEET = 'application/vnd.openxmlformats-officedocument.spreadsheetml';

/**
 * G11, Excel: one sheet, the products in rows and the buyers in columns. The quantities and the amounts are formulas
 * (a line is rounded to the cent first, as in the app), with their result stored too; the cartons and the weights are
 * values. Products and buyers with no purchase are left out.
 * shortcut: no option to show the empty lines; add it with the query of the screen if a user asks.
 */
export function summaryXlsx(
  name: string,
  summary: PurchaseSummaryDto,
  empty = false,
): Uint8Array {
  const products = summary.products.filter((p) => empty || num(p.quantity) > 0);
  const buyers = summary.buyers.filter((b) => empty || b.lines.length > 0);
  const lineOf = new Map(
    buyers.map((b) => [
      b.userId,
      new Map(b.lines.map((l) => [l.productId, l])),
    ]),
  );
  const n = products.length;
  // Columns: A product, B price, C unit, then the buyers, then quantity, cartons, weight, amount.
  const first = 3;
  const last = first + buyers.length - 1;
  const qtyCol = first + buyers.length;
  // With no purchase there is nothing to add up: plain values, no formula over an empty range.
  const calc = (formula: string, value: number, style?: Style): Cell =>
    n > 0 && buyers.length > 0 ? { formula, value, style } : { value, style };

  const rows: (Cell | undefined)[][] = [
    [
      { text: name, bold: true },
      { text: 'Prix (€)', bold: true },
      { text: 'Unité', bold: true },
      ...buyers.map((b) => ({
        text: `${b.firstName} ${b.lastName}`,
        bold: true,
      })),
      { text: 'Quantité', bold: true },
      { text: 'Cartons', bold: true },
      { text: 'Poids (kg)', bold: true },
      { text: 'Montant (€)', bold: true },
    ],
  ];
  products.forEach((p, i) => {
    const r = i + 2;
    const range = `${column(first)}${r}:${column(last)}${r}`;
    rows.push([
      { text: p.name },
      { value: euros(p.priceCents), style: 1 },
      { text: p.unit },
      ...buyers.map((b) => {
        const line = lineOf.get(b.userId)?.get(p.productId);
        return line ? { value: num(line.quantity) } : undefined;
      }),
      calc(`SUM(${range})`, num(p.quantity)),
      p.packages === null ? undefined : { value: p.packages },
      p.weightKg === null ? undefined : { value: num(p.weightKg) },
      calc(`SUMPRODUCT(ROUND($B${r}*${range},2))`, euros(p.amountCents), 1),
    ]);
  });
  const total = column(qtyCol + 3);
  rows.push(
    [
      { text: 'Poids (kg)' },
      undefined,
      undefined,
      ...buyers.map((b) => ({ value: num(b.weightKg) })),
      undefined,
      undefined,
      { value: num(summary.totals.weightKg) },
    ],
    [
      { text: 'Montant (€)' },
      undefined,
      undefined,
      ...buyers.map((b, i) => {
        const col = column(first + i);
        return calc(
          `SUMPRODUCT(ROUND($B$2:$B$${n + 1}*${col}$2:${col}$${n + 1},2))`,
          euros(b.amountCents),
          1,
        );
      }),
      undefined,
      undefined,
      undefined,
      calc(
        `SUM(${total}2:${total}${n + 1})`,
        euros(summary.totals.amountCents),
        1,
      ),
    ],
  );

  const sheetRows = rows
    .map((cells, i) => {
      const r = i + 1;
      return `<row r="${r}">${cells
        .map((c, k) => cellXml(`${column(k)}${r}`, c))
        .join('')}</row>`;
    })
    .join('');
  const files: Record<string, string> = {
    '[Content_Types].xml': `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${SHEET}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${SHEET}.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${SHEET}.styles+xml"/></Types>`,
    '_rels/.rels': `${XML}<Relationships xmlns="${PKG}"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `${XML}<workbook xmlns="${NS}" xmlns:r="${REL}"><sheets><sheet name="Récapitulatif" sheetId="1" r:id="rId1"/></sheets><calcPr fullCalcOnLoad="1"/></workbook>`,
    'xl/_rels/workbook.xml.rels': `${XML}<Relationships xmlns="${PKG}"><Relationship Id="rId1" Type="${REL}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${REL}/styles" Target="styles.xml"/></Relationships>`,
    // Style 1: two decimals; style 2: bold.
    'xl/styles.xml': `${XML}<styleSheet xmlns="${NS}"><numFmts count="1"><numFmt numFmtId="164" formatCode="0.00"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs></styleSheet>`,
    'xl/worksheets/sheet1.xml': `${XML}<worksheet xmlns="${NS}"><sheetViews><sheetView workbookViewId="0"><pane xSplit="3" ySplit="1" topLeftCell="D2" activePane="bottomRight" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="1" width="30" customWidth="1"/></cols><sheetData>${sheetRows}</sheetData></worksheet>`,
  };
  return zipSync(
    Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])),
  );
}
