"use client"

import { useEffect, useRef, useState, type RefObject } from "react"
import { useTranslation } from "@/components/language"
import { type PhotoView } from "@/lib/simulator/catalog"
import { type FilmLayer } from "@/lib/simulator/film-configuration"
import { type Category } from "@/lib/simulator/films"
import { buildPhotoMask, paintSurface } from "@/lib/simulator/preview"

export function PhotoPreview({ view, layers, original, highlightedCategory, canvas, onReady }: {
  view: PhotoView; layers: readonly FilmLayer[]; original: boolean; highlightedCategory?: Category
  canvas: RefObject<HTMLCanvasElement | null>; onReady: (ready: boolean) => void
}) {
  const t = useTranslation()
  const [unavailable, setUnavailable] = useState(false)
  const [image, setImage] = useState<HTMLImageElement>()
  const masks = useRef(new Map<string, Uint8ClampedArray>())

  useEffect(() => {
    const next = new Image()
    next.onload = () => setImage(next)
    next.onerror = () => setUnavailable(true)
    next.src = view.source
    return () => { next.onload = null; next.onerror = null }
  }, [view.source])

  useEffect(() => {
    const target = canvas.current
    if (!image || !target) return
    const context = target.getContext("2d", { willReadFrequently: true })
    if (!context) { setUnavailable(true); return }
    const frame = requestAnimationFrame(() => {
      context.drawImage(image, 0, 0, view.width, view.height)
      if (!original && layers.length) {
        const pixels = context.getImageData(0, 0, view.width, view.height)
        const source = layers.length > 1 ? pixels.data.slice() : pixels.data
        for (const { film, coverage } of layers) {
          const trim = film.category === "chrome"
          const maskKey = trim ? "trim" : coverage
          let mask = masks.current.get(maskKey)
          if (!mask) {
            mask = buildPhotoMask(view, film, coverage) ?? undefined
            if (mask) masks.current.set(maskKey, mask)
          }
          if (mask) paintSurface(pixels.data, mask, film, trim ? 0.60 : view.paintReference, highlightedCategory === film.category, source)
        }
        context.putImageData(pixels, 0, 0)
      }
      onReady(true)
    })
    return () => cancelAnimationFrame(frame)
  }, [image, view, layers, original, highlightedCategory, canvas, onReady])

  return <div className="relative grid h-full w-full place-items-center overflow-hidden bg-[#12151a]">
    <canvas ref={canvas} width={view.width} height={view.height} className="absolute inset-0 block h-full w-full object-contain"
      aria-label={t(original ? "Original vehicle photo" : "Vehicle film preview")} />
    {(!image || unavailable) && <p className="absolute mx-4 rounded-lg bg-black/70 px-4 py-2 text-sm text-white" role="status">
      {t(unavailable ? "This vehicle view could not be loaded." : "Loading vehicle…")}
    </p>}
  </div>
}
