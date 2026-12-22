import { normalizeUnit } from './normalize-unit';

describe('normalizeUnit (T4)', () => {
  it.each([
    ['kilo', 'kg'],
    ['Kilos', 'kg'],
    ['  kg ', 'kg'],
    ['litre', 'l'],
    ['grammes', 'g'],
    ['gr', 'g'],
    // UNIT_AUTO_TRANSLATE of the current app.
    ['1', 'pièce'],
    ['piece', 'pièce'],
    ['Unité', 'pièce'],
    ['unite', 'pièce'],
  ])('writes « %s » as « %s », with no weight', (raw, unit) => {
    expect(normalizeUnit(raw)).toEqual({ unit });
  });

  it('turns a fraction of a kilo into grams and a weight', () => {
    expect(normalizeUnit('0,5 kg')).toEqual({ unit: '500g', weightKg: 0.5 });
    expect(normalizeUnit('0.25kilo')).toEqual({ unit: '250g', weightKg: 0.25 });
    // `0.57 * 1000` is 569.9999999999999: rounded, not cut.
    expect(normalizeUnit('0,57 kg')).toEqual({ unit: '570g', weightKg: 0.57 });
    expect(normalizeUnit('0,07 kg')).toEqual({ unit: '70g', weightKg: 0.07 });
  });

  it('writes a single one as the bare unit', () => {
    expect(normalizeUnit('1 kg')).toEqual({ unit: 'kg' });
    expect(normalizeUnit('1,0 litre')).toEqual({ unit: 'l' });
    expect(normalizeUnit('1 g')).toEqual({ unit: 'g' });
  });

  it('keeps the unit of any other amount, with a point as decimal mark', () => {
    expect(normalizeUnit('2 kg')).toEqual({ unit: '2kg' });
    expect(normalizeUnit('1,5 kg')).toEqual({ unit: '1.5kg' });
    expect(normalizeUnit('500 g')).toEqual({ unit: '500g' });
    expect(normalizeUnit('1500 g')).toEqual({ unit: '1500g' });
    expect(normalizeUnit('0,5 g')).toEqual({ unit: '0.5g' });
    expect(normalizeUnit('10,5 kg')).toEqual({ unit: '10.5kg' });
  });

  it('keeps the text of an amount that rounds to nothing (0 kg, 0 l)', () => {
    expect(normalizeUnit('0 kg')).toEqual({ unit: '0 kg' });
    expect(normalizeUnit('0,0004 l')).toEqual({ unit: '0,0004 l' });
  });

  it('turns a fraction of a litre into centilitres, or millilitres', () => {
    expect(normalizeUnit('0,75 l')).toEqual({ unit: '75cl' });
    expect(normalizeUnit('0.5 litre')).toEqual({ unit: '50cl' });
    expect(normalizeUnit('0,125 l')).toEqual({ unit: '125ml' });
    expect(normalizeUnit('0,33 l')).toEqual({ unit: '33cl' });
  });

  it('keeps the unit of any other volume', () => {
    expect(normalizeUnit('33 cl')).toEqual({ unit: '33cl' });
    expect(normalizeUnit('250 ml')).toEqual({ unit: '250ml' });
    expect(normalizeUnit('1,5 litres')).toEqual({ unit: '1.5l' });
    expect(normalizeUnit('2 l')).toEqual({ unit: '2l' });
  });

  it('keeps the unit of a free text, as typed', () => {
    expect(normalizeUnit('3 Bottes')).toEqual({ unit: '3Bottes' });
    expect(normalizeUnit('1 botte')).toEqual({ unit: 'botte' });
    expect(normalizeUnit('2 pieces')).toEqual({ unit: '2pieces' });
    expect(normalizeUnit('2 unité')).toEqual({ unit: '2 unité' });
  });

  it('keeps a too long number as text', () => {
    expect(normalizeUnit('99999999999 kg')).toEqual({ unit: '99999999999 kg' });
  });

  it('keeps any other text, trimmed', () => {
    expect(normalizeUnit('  pièce ')).toEqual({ unit: 'pièce' });
    expect(normalizeUnit('pot  de 500g')).toEqual({ unit: 'pot de 500g' });
  });
});
