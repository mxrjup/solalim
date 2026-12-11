import { FileValidator } from '@nestjs/common';

export interface ImageType {
  extension: 'jpg' | 'png' | 'webp';
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
}

/** Reads the file signature (magic bytes): the client mimetype and file name prove nothing. */
export function detectImageType(buffer: Buffer): ImageType | undefined {
  const starts = (bytes: number[], offset = 0) =>
    bytes.every((byte, i) => buffer[offset + i] === byte);

  if (starts([0xff, 0xd8, 0xff]))
    return { extension: 'jpg', mimeType: 'image/jpeg' };
  if (starts([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    return { extension: 'png', mimeType: 'image/png' };
  // "RIFF" .... "WEBP"
  if (starts([0x52, 0x49, 0x46, 0x46]) && starts([0x57, 0x45, 0x42, 0x50], 8))
    return { extension: 'webp', mimeType: 'image/webp' };
  return undefined;
}

export class ImageTypeValidator extends FileValidator {
  constructor() {
    super({});
  }

  isValid(file?: Express.Multer.File): boolean {
    return !!file?.buffer && detectImageType(file.buffer) !== undefined;
  }

  buildErrorMessage(): string {
    return 'The image must be a JPEG, PNG or WebP file';
  }
}
