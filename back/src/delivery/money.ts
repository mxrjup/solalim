/** 1250 → « 12,50 € ». */
export const money = (cents: number): string =>
  `${(cents / 100).toFixed(2).replace('.', ',')} €`;

/** « 1.500 » → « 1,5 » (3 digits, no useless zero). */
export const decimal = (text: string): string =>
  String(Number(text)).replace('.', ',');
