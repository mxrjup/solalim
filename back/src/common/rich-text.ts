import sanitizeHtml from 'sanitize-html';

/** Longest rich text kept, after cleaning (ADR 0008, section 9). */
export const RICH_TEXT_MAX = 20_000;

const options: sanitizeHtml.IOptions = {
  allowedTags: [
    'p',
    'br',
    'strong',
    'em',
    'u',
    's',
    'h2',
    'h3',
    'ul',
    'ol',
    'li',
    'blockquote',
    'a',
  ],
  allowedAttributes: { a: ['href', 'rel'] },
  allowedSchemes: ['http', 'https', 'mailto'],
  allowedSchemesAppliedToAttributes: ['href'],
  allowProtocolRelative: false,
  // The rel below replaces any rel sent by the caller.
  transformTags: {
    a: sanitizeHtml.simpleTransform('a', {
      rel: 'noopener noreferrer nofollow',
    }),
  },
};

/** Keeps the safe formatting of a rich text and drops everything else (ADR 0008, section 9). Run on every write. */
export const cleanRichText = (html: string): string =>
  sanitizeHtml(html, options);

/** class-transformer step for a rich text field: clean it, then let `@MaxLength(RICH_TEXT_MAX)` check the cleaned text. */
export const richText = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? cleanRichText(value).trim() : value;
