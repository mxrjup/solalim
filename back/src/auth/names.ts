/** « jEAN-pierre  de la Fontaine » becomes « Jean-Pierre De La Fontaine » (inventory V4: names put back in shape). */
export const formatName = (text: string) =>
  text
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .replace(
      /(^|[\s'’-])(\p{L})/gu,
      (_, sep: string, c: string) => sep + c.toUpperCase(),
    );
