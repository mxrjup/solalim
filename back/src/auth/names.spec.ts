import { formatName } from './names';

describe('formatName', () => {
  it('puts a name back in shape', () => {
    expect(formatName('  jEAN-pierre   de la fontaine ')).toBe(
      'Jean-Pierre De La Fontaine',
    );
    expect(formatName("o'brien")).toBe("O'Brien");
    expect(formatName('ÉLÉONORE')).toBe('Éléonore');
  });
});
