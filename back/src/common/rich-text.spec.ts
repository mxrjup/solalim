import { cleanRichText, richText } from './rich-text';

describe('cleanRichText', () => {
  it('keeps the allowed formatting', () => {
    const html =
      '<h2>Titre</h2><p>Un <strong>gras</strong>, <em>italique</em>, <u>souligné</u>, <s>barré</s>.<br /></p><ul><li>un</li></ul><ol><li>deux</li></ol><blockquote>cité</blockquote>';
    expect(cleanRichText(html)).toBe(html);
  });

  it('keeps a link, forces its rel and drops its other attributes', () => {
    expect(
      cleanRichText(
        '<a href="https://example.org/a?b=1" rel="me" target="_blank" onclick="x()" style="color:red">lien</a>',
      ),
    ).toBe(
      '<a href="https://example.org/a?b=1" rel="noopener noreferrer nofollow">lien</a>',
    );
    expect(
      cleanRichText('<a href="mailto:a@example.org">écrire</a>'),
    ).toContain('href="mailto:a@example.org"');
  });

  const ATTACKS = [
    '<script>alert(1)</script>ok',
    '<img src=x onerror=alert(1)>ok',
    '<svg onload=alert(1)><circle/></svg>ok',
    '<svg><style><img src=x onerror=alert(1)></style></svg>ok',
    '<iframe src="https://example.org"></iframe>ok',
    '<p onmouseover="alert(1)">ok</p>',
    '<style>body{display:none}</style>ok',
    '<object data="x"></object>ok',
    '<form action="x"><input name="a"></form>ok',
    '<p style="position:fixed">ok</p>',
    '<math><mtext></p><img src=x onerror=alert(1)></mtext></math>ok',
    '<math><annotation-xml><img src=x onerror=alert(1)></annotation-xml></math>ok',
    '<noscript><p title="</noscript><img src=x onerror=alert(1)>">ok</noscript>',
    '<template><img src=x onerror=alert(1)></template>ok',
    '<textarea></textarea><img src=x onerror=alert(1)>ok',
    '<xmp><img src=x onerror=alert(1)></xmp>ok',
    '<![CDATA[<img src=x onerror=alert(1)>]]>ok',
    '<base href="https://evil.example"><meta http-equiv="refresh" content="0;url=x"><link rel="stylesheet" href="x">ok',
    '<details open ontoggle=alert(1)>ok</details>',
    '<a href="https://example.org"><a href="javascript:alert(1)">ok</a></a>',
    '<A HREF="JAVASCRIPT:alert(1)" REL="x" ONCLICK="alert(1)">ok</A>',
    '<a href=javascript:alert(1)>ok</a>',
  ];

  /** Only the allowed tags, and no attribute but href and rel on a link. */
  const isClean = (html: string) =>
    [...html.matchAll(/<\/?([a-z0-9]+)([^>]*)>/gi)].every(
      ([, tag, attributes]) =>
        /^(p|br|strong|em|u|s|h2|h3|ul|ol|li|blockquote|a)$/.test(tag) &&
        (tag === 'a'
          ? /^(\s+(href|rel)="[^"]*")*\s*$/.test(attributes)
          : /^\s*\/?$/.test(attributes)),
    ) && !/javascript:|data:|vbscript:/i.test(html);

  it.each(ATTACKS)('keeps only safe markup of %s', (input) => {
    const out = cleanRichText(input);
    expect(isClean(out)).toBe(true);
    expect(out).not.toMatch(/alert\(1\)\s*>|onerror|onload|ontoggle/i);
    expect(cleanRichText(out)).toBe(out);
  });

  it.each([
    'javascript:alert(1)',
    'JaVaScRiPt:alert(1)',
    '  javascript:alert(1)',
    'java\tscript:alert(1)',
    '\u0001javascript:alert(1)',
    'data:text/html;base64,PHNjcmlwdD4=',
    'vbscript:msgbox(1)',
    '//example.org/x',
    '&#106;avascript:alert(1)',
    '&#x6A;avascript&colon;alert(1)',
    'java&Tab;script:alert(1)',
    'java&NewLine;script:alert(1)',
  ])('drops the href %j', (href) => {
    const out = cleanRichText(`<a href="${href}">lien</a>`);
    expect(out).not.toContain('href=');
    expect(out).toContain('lien');
  });

  it('escapes the text, so an entity cannot rebuild a tag', () => {
    expect(cleanRichText('&lt;script&gt;alert(1)&lt;/script&gt;')).toBe(
      '&lt;script&gt;alert(1)&lt;/script&gt;',
    );
    expect(cleanRichText('a < b & c')).toBe('a &lt; b &amp; c');
  });

  it('returns an empty text for an empty or tag-only text', () => {
    expect(cleanRichText('')).toBe('');
    expect(cleanRichText('<script>alert(1)</script>')).toBe('');
  });

  it('gives a link without href the forced rel only', () => {
    expect(cleanRichText('<a>x</a>')).toBe(
      '<a rel="noopener noreferrer nofollow">x</a>',
    );
  });
});

describe('richText transform', () => {
  it('cleans and trims a string, and lets any other value reach the validators', () => {
    expect(richText({ value: '  <p>a</p><script>x</script> ' })).toBe(
      '<p>a</p>',
    );
    expect(richText({ value: 12 })).toBe(12);
    expect(richText({ value: undefined })).toBeUndefined();
    expect(richText({ value: null })).toBeNull();
    const list = ['<script>x</script>'];
    expect(richText({ value: list })).toBe(list);
    // A required field sees the cleaned text: nothing left means empty.
    expect(richText({ value: '<script>x</script>' })).toBe('');
  });
});
