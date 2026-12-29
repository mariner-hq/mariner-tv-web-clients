// Older servers send full-size originals. Keep small, reusable blobs in the
// viewer cache so scrolling back doesn't decode those originals again.
export async function thumbnail(blob: Blob, width: number, cancelled: () => boolean) {
  if (cancelled() || typeof createImageBitmap !== 'function') return blob
  const bitmap = await createImageBitmap(blob)
  try {
    if (cancelled() || bitmap.width <= width && bitmap.height <= 900) return blob
    return await encode(bitmap, width, blob)
  } finally {
    bitmap.close()
  }
}

async function encode(bitmap: ImageBitmap, width: number, blob: Blob) {
  const canvas = document.createElement('canvas')
  const scale = Math.min(1, width / bitmap.width, 900 / bitmap.height)
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  const context = canvas.getContext('2d')
  if (!context) return blob
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  const type = blob.type === 'image/png' ? blob.type : 'image/jpeg'
  return new Promise<Blob>(resolve => {
    canvas.toBlob(result => { resolve(result ?? blob) }, type, .86)
  })
}
