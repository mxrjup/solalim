const SIDE = 600

/**
 * Cuts the middle square of a picture and reduces it to 600 × 600 px, in JPEG (T7): a phone photo
 * of several MB is sent as some tens of kB. Throws when the browser cannot read the file.
 */
export async function squareImage(file: Blob): Promise<Blob> {
  const picture = await createImageBitmap(file)
  const side = Math.min(picture.width, picture.height)
  const size = Math.min(side, SIDE)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const context = canvas.getContext('2d')!
  // JPEG has no transparency: without this, the transparent parts of a PNG turn black.
  context.fillStyle = '#fff'
  context.fillRect(0, 0, size, size)
  const [x, y] = [(picture.width - side) / 2, (picture.height - side) / 2]
  context.drawImage(picture, x, y, side, side, 0, 0, size, size)
  picture.close()
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('No image'))),
      'image/jpeg',
      0.85,
    ),
  )
}
