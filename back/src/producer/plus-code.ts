const ALPHABET = '23456789CFGHJMPQRVWX';
/** A full code: 8 digits, "+", then 0 or 2 digits. */
const FULL_CODE = new RegExp(`^[${ALPHABET}]{8}\\+(?:[${ALPHABET}]{2})?$`);
/** Value of the 5 pairs of digits, in 1/8000 degree (20°, 1°, 0.05°, 0.0025°, 0.000125°). */
const PLACES = [160000, 8000, 400, 20, 1];

/**
 * Centre of the area of a full Plus Code (T6, Open Location Code), or `null` if the text is not a
 * full code of 8 or 10 digits. shortcut: no short code (needs a reference place) and no 11th digit
 * and beyond; a 10-digit code is about 14 m wide, enough for a producer.
 */
export function decodePlusCode(
  text: string,
): { latitude: number; longitude: number } | null {
  const code = text.trim().toUpperCase();
  if (!FULL_CODE.test(code)) return null;
  const digits = [...code.replace('+', '')].map((c) => ALPHABET.indexOf(c));
  let lat = 0;
  let lng = 0;
  for (let pair = 0; pair < digits.length / 2; pair++) {
    lat += digits[2 * pair] * PLACES[pair];
    lng += digits[2 * pair + 1] * PLACES[pair];
  }
  const size = PLACES[digits.length / 2 - 1];
  if (lat >= 180 * 8000 || lng >= 360 * 8000) return null;
  const round = (units: number, origin: number) =>
    Math.round((origin + (units + size / 2) / 8000) * 1e6) / 1e6;
  return { latitude: round(lat, -90), longitude: round(lng, -180) };
}
