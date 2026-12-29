import { coveredPanel, type Attribution, type Coverage, type Panel, type PhotoView } from "./catalog"
import { materialProfiles, type Film } from "./films"

function rgb(hexColor: string): [number, number, number] {
  return [1, 3, 5].map((start) => Number.parseInt(hexColor.slice(start, start + 2), 16)) as [number, number, number]
}

export function paintSurface(pixels: Uint8ClampedArray, mask: Uint8ClampedArray, film: Film, reference: number, highlightCoverage = false, source = pixels) {
  const color = film.color ? rgb(film.color) : null
  const finish = materialProfiles[film.finish]
  const trim = film.category === "chrome"
  const specular = finish.reflection * (trim ? 0.34 : 1)
  const guide = [10, 112, 208]

  for (let index = 0; index < pixels.length; index += 4) {
    const strength = mask[index + 3] / 255
    if (strength === 0) continue
    const luminance = (source[index] * 0.2126 + source[index + 1] * 0.7152 + source[index + 2] * 0.0722) / 255
    const diffuse = Math.min(1.13, Math.pow(luminance / reference, 1.32))
    const reflectance = Math.pow(Math.max(0, (luminance - reference * 0.88) / (1 - reference * 0.88)), 1.7)
    for (let channel = 0; channel < 3; channel++) {
      const current = pixels[index + channel]
      let next: number
      if (color) {
        next = color[channel] * diffuse + (255 - color[channel]) * specular * reflectance + luminance * (trim ? 3 : 7)
      } else {
        const texture = film.finish === "gloss" ? 1 + reflectance * 0.07 : 1 - reflectance * (film.finish === "satin" ? 0.21 : 0.32)
        next = current * texture
      }
      if (highlightCoverage) next = next * 0.72 + guide[channel] * 0.28
      pixels[index + channel] = Math.round(current + (next - current) * strength)
    }
  }
}

export function buildPhotoMask(view: PhotoView, film: Film, coverage: Coverage) {
  const layer = document.createElement("canvas")
  layer.width = view.width
  layer.height = view.height
  const context = layer.getContext("2d", { willReadFrequently: true })
  if (!context) return null
  if (film.category === "chrome") {
    context.lineCap = "round"
    context.lineJoin = "round"
    for (const [path, width] of view.trim ?? []) {
      context.lineWidth = width
      context.stroke(new Path2D(path))
    }
  } else {
    for (const [panel, paths] of Object.entries(view.panels)) {
      if (!coveredPanel(panel as Panel, coverage)) continue
      for (const path of paths) context.fill(new Path2D(path), "evenodd")
    }
  }
  return context.getImageData(0, 0, view.width, view.height).data
}

export function exportPreview(canvas: HTMLCanvasElement, name: string, label: string, credit?: Attribution) {
  const out = document.createElement("canvas")
  out.width = canvas.width
  const padding = Math.max(12, Math.round(out.width * 0.02))
  const font = Math.max(12, Math.round(out.width * 0.015))
  out.height = canvas.height + font * (credit ? 4 : 1) + padding * 2
  const context = out.getContext("2d")
  if (!context) return
  context.drawImage(canvas, 0, 0)
  context.fillStyle = "#121720"
  context.fillRect(0, canvas.height, out.width, out.height - canvas.height)
  context.fillStyle = "#ffffff"
  context.font = `600 ${font}px system-ui`
  context.fillText(`${name}  ·  ${label}`, padding, canvas.height + padding + font, out.width - 2 * padding)
  if (credit) {
    context.fillStyle = "#c5ceda"
    context.font = `${font}px system-ui`
    context.fillText(`${credit.author} · ${credit.license} · DetailFlow preview`, padding, canvas.height + padding + font * 2.4, out.width - 2 * padding)
    context.fillText(`${credit.source}  ·  ${credit.licenseUrl}`, padding, canvas.height + padding + font * 3.6, out.width - 2 * padding)
  }
  const link = document.createElement("a")
  link.download = `${name.replace(/[^\p{L}\p{N}-]+/gu, "-")}-detailflow.png`
  link.href = out.toDataURL("image/png")
  link.click()
}
