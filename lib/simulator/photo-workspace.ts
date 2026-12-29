export async function readVehiclePhoto(file: File) {
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    if (image.naturalWidth < 40 || image.naturalHeight < 40) throw new Error("Image is too small")
    const scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight))
    const photo = document.createElement("canvas")
    photo.width = Math.round(image.naturalWidth * scale)
    photo.height = Math.round(image.naturalHeight * scale)
    const context = photo.getContext("2d", { willReadFrequently: true })!
    context.fillStyle = "#fff"
    context.fillRect(0, 0, photo.width, photo.height)
    context.drawImage(image, 0, 0, photo.width, photo.height)
    return photo
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function paintReference(pixels: Uint8ClampedArray, mask: Uint8ClampedArray) {
  const levels = new Uint32Array(256)
  let count = 0
  for (let index = 0; index < pixels.length; index += 16) {
    if (mask[index + 3] < 128) continue
    const value = Math.round(pixels[index] * 0.2126 + pixels[index + 1] * 0.7152 + pixels[index + 2] * 0.0722)
    levels[value]++
    count++
  }
  if (!count) return 0.77
  let subtotal = 0
  for (let tone = 0; tone < levels.length; tone++) {
    subtotal += levels[tone]
    if (subtotal >= count * 0.72) return Math.max(0.10, Math.min(0.87, tone / 255))
  }
  return 0.77
}
