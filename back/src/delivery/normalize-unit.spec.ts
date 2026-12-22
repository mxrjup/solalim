import { normalizeUnit } from './normalize-unit';

describe('normalizeUnit (T4)', () => {
  it.each([
    ['kilo', 'kg'],
    ['Kilos', 'kg'],
    ['  kg ', 'kg'],
    ['litre', 'l'],
    ['grammes', 'g'],
  ])('writes « %s » as « %s », with no weight', (raw, unit) => {
    expect(normalizeUnit(raw)).toEqual({ unit });
  });

  it('turns a mass into grams and a weight', () => {
    expect(normalizeUnit('0,5 kg')).toEqual({ unit: '500g', weightKg: 0.5 });
    expect(normalizeUnit('0.25kilo')).toEqual({ unit: '250g', weightKg: 0.25 });
    expect(normalizeUnit('500 g')).toEqual({ unit: '500g', weightKg: 0.5 });
    expect(normalizeUnit('2 kg')).toEqual({ unit: '2kg', weightKg: 2 });
    expect(normalizeUnit('1500 g')).toEqual({ unit: '1,5kg', weightKg: 1.5 });
  });

  it('keeps the text of an amount too small to write (0 g, 0 cl)', () => {
    expect(normalizeUnit('0,0001 g')).toEqual({ unit: '0,0001 g' });
    expect(normalizeUnit('0,001 ml')).toEqual({ unit: '0,001 ml' });
  });

  it('turns a volume into centilitres', () => {
    expect(normalizeUnit('0,75 l')).toEqual({ unit: '75cl' });
    expect(normalizeUnit('33 cl')).toEqual({ unit: '33cl' });
    expect(normalizeUnit('250 ml')).toEqual({ unit: '25cl' });
    expect(normalizeUnit('1,5 litres')).toEqual({ unit: '1,5l' });
  });

  it('does not leave float noise, and keeps a too long number as text', () => {
    expect(normalizeUnit('0,07 kg')).toEqual({ unit: '70g', weightKg: 0.07 });
    expect(normalizeUnit('99999999999 kg')).toEqual({ unit: '99999999999 kg' });
  });

  it('keeps any other text, trimmed', () => {
    expect(normalizeUnit('  pièce ')).toEqual({ unit: 'pièce' });
    expect(normalizeUnit('pot  de 500g')).toEqual({ unit: 'pot de 500g' });
    expect(normalizeUnit('0 kg')).toEqual({ unit: '0 kg' });
  });
});
