// Standalone worker. Only local image bytes and target widths cross this boundary.
interface Job { blob: Blob; width: number }

async function resize({ blob, width }: Job) {
  const image = await createImageBitmap(blob)
  try {
    const scale = Math.min(1, width / image.width, 900 / image.height)
    if (scale === 1) return blob
    const canvas = new OffscreenCanvas(Math.round(image.width * scale), Math.round(image.height * scale))
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context) return blob
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    const type = blob.type === 'image/png' ? blob.type : 'image/jpeg'
    return await canvas.convertToBlob({ type, quality: .86 })
  } finally {
    image.close()
  }
}

self.onmessage = ({ data }: MessageEvent<Job>) => {
  void resize(data).then(result => { self.postMessage(result) }, () => { self.postMessage(null) })
}
