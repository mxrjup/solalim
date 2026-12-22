import { decodePlusCode } from './plus-code';

describe('decodePlusCode', () => {
  it('finds the centre of the area (Eiffel Tower)', () => {
    const point = decodePlusCode('8FW4V75V+8Q')!;
    expect(point.latitude).toBeCloseTo(48.8584, 3);
    expect(point.longitude).toBeCloseTo(2.2944, 3);
  });

  it('reads a code of 8 digits, in lower case, with spaces around', () => {
    const point = decodePlusCode(' 8fw4v75v+ ')!;
    // About 275 m wide: the centre is within 0.0014° of a 10-digit one.
    expect(point.latitude).toBeCloseTo(48.8584, 2);
    expect(point.longitude).toBeCloseTo(2.2944, 2);
  });

  it('refuses a short code, an odd length, a wrong letter or an impossible place', () => {
    for (const bad of [
      'V75V+8Q',
      '8FW4V75V+8',
      '8FW4V75V+8QQ9',
      '8FW4V75V8Q',
      '8FW4V75A+8Q',
      'XXXXXXXX+XX',
      '',
    ])
      expect(decodePlusCode(bad)).toBeNull();
  });
});
