/**
 * Spellings of a unit, by the unit they give (lower case). The first six lines are
 * `UNIT_AUTO_TRANSLATE` of the current app; the others are more spellings of ours, which it keeps as typed.
 */
const TRANSLATE = new Map(
  Object.entries({
    '1': 'pièce',
    piece: 'pièce',
    unité: 'pièce',
    unite: 'pièce',
    kilo: 'kg',
    gr: 'g',
    kg: 'kg',
    kgs: 'kg',
    kilos: 'kg',
    kilogramme: 'kg',
    kilogrammes: 'kg',
    g: 'g',
    gramme: 'g',
    grammes: 'g',
    l: 'l',
    litre: 'l',
    litres: 'l',
    cl: 'cl',
    centilitre: 'cl',
    centilitres: 'cl',
    ml: 'ml',
    millilitre: 'ml',
    millilitres: 'ml',
  }),
);

/**
 * Cleans the unit typed for a product (T4), like `models.py:Product._normalize_unit` of the current
 * app (same `UNIT_TRANSLATE_REGEXP`, same arithmetic):
 * - « kilo » gives « kg », « unité » gives « pièce »; « 1 kg » gives « kg » (a single one);
 * - « 0,5 kg » gives « 500g » and a weight of 0.5 kg: only a fraction of a kilo has a weight;
 * - « 0,75 l » gives « 75cl », « 0,125 l » gives « 125ml » (centilitres when the millilitres are a multiple of 10);
 * - any other amount keeps its unit, with a point as decimal mark: « 1500 g » gives « 1500g », « 1,5 l » gives « 1.5l », « 250 ml » gives « 250ml », « 3 bottes » gives « 3bottes »;
 * - any other text (« botte ») stays, trimmed.
 * Not taken from the Django code: spaces are trimmed and squeezed first; the case of kg, g, l, cl and ml does
 * not matter (« 0,5 KG » is « 500g » with a weight, there it stays « 0.5KG »); « 2,0 kg » is « 2kg » (there « 2.0kg »);
 * an amount of zero (« 0 kg », « 0 l », « 0 bottes ») stays as typed (there « 0g », « 0cl »); a number over 7 digits or
 * with more than 3 decimals stays as typed; a missing unit gives « pièce » there where the field is required here.
 */
export function normalizeUnit(raw: string): {
  unit: string;
  weightKg?: number;
} {
  const typed = raw.trim().replace(/\s+/g, ' ');
  const match = /^(\d{1,7})(?:[,.](\d{1,3}))?\s*([A-Za-z]+)$/.exec(typed);
  if (!match) return { unit: TRANSLATE.get(typed.toLowerCase()) ?? typed };
  const [, integral, fraction, name] = match;
  const unit = TRANSLATE.get(name.toLowerCase()) ?? name;
  const count = Number(fraction ? `${integral}.${fraction}` : integral);
  if (!(count > 0)) return { unit: typed };
  if (count === 1) return { unit };
  if (integral === '0' && unit === 'kg') {
    // Rounded, not cut: `0.57 * 1000` is 569.9999999999999 in JavaScript.
    return { unit: `${Math.round(count * 1000)}g`, weightKg: count };
  }
  if (integral === '0' && unit === 'l') {
    const ml = Math.round(count * 1000);
    return { unit: ml % 10 === 0 ? `${ml / 10}cl` : `${ml}ml` };
  }
  return { unit: `${count}${unit}` };
}
