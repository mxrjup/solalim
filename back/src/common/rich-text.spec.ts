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

  it.each([
    '<script>alert(1)</script>ok',
    '<img src=x onerror=alert(1)>ok',
    '<svg onload=alert(1)><circle/></svg>ok',
    '<iframe src="https://example.org"></iframe>ok',
    '<p onmouseover="alert(1)">ok</p>',
    '<style>body{display:none}</style>ok',
    '<object data="x"></object>ok',
    '<form action="x"><input name="a"></form>ok',
    '<p style="position:fixed">ok</p>',
    '<math><mtext></p><img src=x onerror=alert(1)></mtext></math>ok',
  ])('removes the active content of %s', (input) => {
    const out = cleanRichText(input);
    expect(out).not.toMatch(
      /<(script|img|svg|iframe|style|object|form|input|math)|on\w+=|style=|alert\(1\)/i,
    );
    expect(out).toContain('ok');
  });

  it.each([
    'javascript:alert(1)',
    'JaVaScRiPt:alert(1)',
    '  javascript:alert(1)',
    'java\tscript:alert(1)',
    'data:text/html;base64,PHNjcmlwdD4=',
    'vbscript:msgbox(1)',
    '//example.org/x',
    '&#106;avascript:alert(1)',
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
});

describe('richText transform', () => {
  it('cleans and trims a string, and lets any other value reach the validators', () => {
    expect(richText({ value: '  <p>a</p><script>x</script> ' })).toBe(
      '<p>a</p>',
    );
    expect(richText({ value: 12 })).toBe(12);
    expect(richText({ value: undefined })).toBeUndefined();
  });
});
