/** Spellings of a unit, by the unit they give. Add a line here to teach a new spelling. */
const ALIASES: Record<string, string[]> = {
  kg: ['kg', 'kgs', 'kilo', 'kilos', 'kilogramme', 'kilogrammes'],
  g: ['g', 'gr', 'gramme', 'grammes'],
  l: ['l', 'litre', 'litres'],
  cl: ['cl', 'centilitre', 'centilitres'],
  ml: ['ml', 'millilitre', 'millilitres'],
};
const UNIT_OF = new Map(
  Object.entries(ALIASES).flatMap(([unit, names]) =>
    names.map((name) => [name, unit] as const),
  ),
);

/** How many grams, or centilitres, one of a unit is. */
const GRAMS = { kg: 1000, g: 1 } as const;
const CENTILITRES = { l: 100, cl: 1, ml: 0.1 } as const;

/** Three digits at most after the point: `0.07 * 1000` is 70.00000000000001 in JavaScript. */
const french = (n: number) =>
  String(Math.round(n * 1000) / 1000).replace('.', ',');

/**
 * Cleans the unit typed for a product (T4). « kilo » gives « kg »; « 0,5 kg » gives « 500g » and a
 * weight of 0.5 kg; « 0,75 l » gives « 75cl ». Any other text (« pièce », « botte ») stays, trimmed.
 * shortcut: the spellings come from the inventory examples, not from models.py:_normalize_unit
 * (not readable from here); complete ALIASES when that function is known.
 */
export function normalizeUnit(raw: string): {
  unit: string;
  weightKg?: number;
} {
  const text = raw.trim().toLowerCase().replace(/\s+/g, ' ');
  const match = /^(\d{1,7}(?:[.,]\d{1,3})?)? ?([a-zé]+)$/.exec(text);
  const unit = match && UNIT_OF.get(match[2]);
  if (!match || !unit) return { unit: raw.trim().replace(/\s+/g, ' ') };
  const count =
    match[1] === undefined ? undefined : Number(match[1].replace(',', '.'));
  if (count === undefined) return { unit };
  if (!(count > 0)) return { unit: raw.trim().replace(/\s+/g, ' ') };
  if (unit in GRAMS) {
    const grams =
      Math.round(count * GRAMS[unit as keyof typeof GRAMS] * 1000) / 1000;
    // Too small to keep (« 0,0001 g »): the text stays as typed.
    if (grams === 0) return { unit: raw.trim().replace(/\s+/g, ' ') };
    return {
      unit: grams < 1000 ? `${french(grams)}g` : `${french(grams / 1000)}kg`,
      weightKg: grams / 1000,
    };
  }
  const cl =
    Math.round(count * CENTILITRES[unit as keyof typeof CENTILITRES] * 100) /
    100;
  if (cl === 0) return { unit: raw.trim().replace(/\s+/g, ' ') };
  return { unit: cl < 100 ? `${french(cl)}cl` : `${french(cl / 100)}l` };
}
