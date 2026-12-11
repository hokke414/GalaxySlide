export interface PickedImage {
  src: string
  width: number
  height: number
  name: string
}

const MAX_DIMENSION = 2200
const MAX_INPUT_BYTES = 20 * 1024 * 1024

const fileToDataUrl = (file: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error ?? new Error('画像を読み込めませんでした'))
    reader.readAsDataURL(file)
  })

const loadImage = (src: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('画像をデコードできませんでした'))
    img.src = src
  })

/**
 * Read an image and downscale very large photos so .glx files stay portable.
 * SVG and small images are embedded unchanged.
 */
export async function processImageFile(file: File): Promise<PickedImage> {
  if (!file.type.startsWith('image/')) throw new Error('画像ファイルではありません')
  if (file.size > MAX_INPUT_BYTES) throw new Error('画像が大きすぎます（20MBまで）')

  const original = await fileToDataUrl(file)
  const img = await loadImage(original)
  const w = img.naturalWidth || 1
  const h = img.naturalHeight || 1

  const keepOriginal =
    file.type === 'image/svg+xml' ||
    file.type === 'image/gif' ||
    (w <= MAX_DIMENSION && h <= MAX_DIMENSION && file.size < 1_500_000)

  if (keepOriginal) {
    return { src: original, width: w, height: h, name: file.name }
  }

  const scale = Math.min(1, MAX_DIMENSION / Math.max(w, h))
  const outW = Math.max(1, Math.round(w * scale))
  const outH = Math.max(1, Math.round(h * scale))
  const canvas = document.createElement('canvas')
  canvas.width = outW
  canvas.height = outH
  const ctx = canvas.getContext('2d')
  if (!ctx) return { src: original, width: w, height: h, name: file.name }
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img, 0, 0, outW, outH)

  const mime = file.type === 'image/png' ? 'image/png' : 'image/jpeg'
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, mime, 0.9),
  )
  if (!blob) return { src: original, width: w, height: h, name: file.name }
  const src = await fileToDataUrl(blob)
  return { src, width: outW, height: outH, name: file.name }
}

export function pickImageFile(): Promise<PickedImage | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'image/*'
    input.onchange = async () => {
      const file = input.files?.[0]
      if (!file) {
        resolve(null)
        return
      }
      try {
        resolve(await processImageFile(file))
      } catch {
        resolve(null)
      }
    }
    input.oncancel = () => resolve(null)
    input.click()
  })
}

/** Fit an image's natural aspect ratio inside a box. */
export function fitImageBox(
  image: { width: number; height: number },
  maxW: number,
  maxH: number,
): { w: number; h: number } {
  const scale = Math.min(maxW / image.width, maxH / image.height)
  return {
    w: Math.round(image.width * Math.min(scale, 1.5)),
    h: Math.round(image.height * Math.min(scale, 1.5)),
  }
}
