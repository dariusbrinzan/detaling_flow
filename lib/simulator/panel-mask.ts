function expandOrShrink(source: Uint8Array, width: number, height: number, radius: number, expand: boolean) {
  const horizontal = new Uint8Array(source.length)
  const result = new Uint8Array(source.length)
  const limit = expand ? 0 : radius * 2
  for (let y = 0; y < height; y++) {
    const row = y * width
    let count = 0
    for (let x = -radius; x < width; x++) {
      if (x + radius < width) count += source[row + x + radius]
      if (x - radius > 0) count -= source[row + x - radius - 1]
      if (x >= 0) horizontal[row + x] = Number(count > limit)
    }
  }
  for (let x = 0; x < width; x++) {
    let count = 0
    for (let y = -radius; y < height; y++) {
      if (y + radius < height) count += horizontal[(y + radius) * width + x]
      if (y - radius > 0) count -= horizontal[(y - radius - 1) * width + x]
      if (y >= 0) result[y * width + x] = Number(count > limit)
    }
  }
  return result
}

export function paintablePanel(logits: Float32Array, width: number, height: number, anchor: number) {
  const mask = Uint8Array.from(logits, (value) => Number(value > 0))
  const radius = Math.max(1, Math.round(Math.max(width, height) * 0.003))
  const closed = expandOrShrink(expandOrShrink(mask, width, height, radius, true), width, height, radius, false)
  const output = new ImageData(width, height)
  const alpha = output.data
  const queue = new Int32Array(mask.length)

  // Keep the region connected to the click, excluding stray islands in the prediction.
  if (!closed[anchor]) return output
  queue[0] = anchor
  alpha[anchor * 4 + 3] = 255
  let size = 1
  function visit(index: number) {
    if (closed[index] && !alpha[index * 4 + 3]) {
      queue[size++] = index
      alpha[index * 4 + 3] = 255
    }
  }
  for (let current = 0; current < size; current++) {
    const index = queue[current]
    const x = index % width
    if (x) visit(index - 1)
    if (x + 1 < width) visit(index + 1)
    if (index >= width) visit(index - width)
    if (index + width < mask.length) visit(index + width)
  }

  // Feather the inside edge by a pixel while leaving the source outside it intact.
  for (let current = 0; current < size; current++) {
    const index = queue[current]
    if (!closed[index - width] || !closed[index + width] || !closed[index - 1] || !closed[index + 1]) {
      alpha[index * 4 + 3] = 160
    }
  }
  return output
}
