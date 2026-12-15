import { jpeg, png, webp } from 'test/images';
import { detectImageType } from './image-type';

describe('detectImageType', () => {
  it('recognises JPEG, PNG and WebP by their signature', () => {
    expect(detectImageType(jpeg)?.extension).toBe('jpg');
    expect(detectImageType(png)?.extension).toBe('png');
    expect(detectImageType(webp)?.extension).toBe('webp');
  });

  it('rejects other content, even if it is named like an image', () => {
    expect(detectImageType(Buffer.from('<svg onload="alert(1)">'))).toBe(
      undefined,
    );
    expect(detectImageType(Buffer.from('<html>'))).toBe(undefined);
    expect(detectImageType(Buffer.alloc(0))).toBe(undefined);
  });
});
