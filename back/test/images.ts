/** Smallest buffers that carry a real image signature. */
export const png = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0,
]);
export const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0]);
export const webp = Buffer.from('RIFF\0\0\0\0WEBPVP8 ', 'latin1');

export function imageFile(buffer = png): Express.Multer.File {
  return {
    buffer,
    size: buffer.length,
    originalname: 'logo.png',
    mimetype: 'image/png',
  } as Express.Multer.File;
}
