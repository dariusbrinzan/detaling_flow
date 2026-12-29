"use client"

import { useEffect, useRef, useState, type PointerEvent } from "react"
import { ArrowUpRight, Download, ImagePlus, Minus, Plus, ScanLine, Undo2 } from "lucide-react"
import { useTranslation } from "@/components/language"
import { Field } from "@/components/record-form"
import { Button } from "@/components/ui/button"
import { films, finishLabels, type Category } from "@/lib/simulator/films"
import type { PhotoPoint } from "@/lib/simulator/panel-selection"
import { paintReference, readVehiclePhoto } from "@/lib/simulator/photo-workspace"
import { exportPreview, paintSurface } from "@/lib/simulator/preview"

const startFilm: Record<Category, string> = { wrap: "3m-g217", ppf: "xpel-stealth", chrome: "trim-3m-g12" }
const categoryNames: Record<Category, string> = { wrap: "Vinyl wrap", ppf: "PPF", chrome: "Chrome delete" }
type Layer = "body" | "trim"
type Tool = "smart" | "brush" | "erase"
type SelectPanel = (point: PhotoPoint) => Promise<ImageData>
type Selection = { mask: HTMLCanvasElement; history: ImageData[]; edited: boolean }
const imageTypes = ["image/jpeg", "image/png", "image/webp", "image/avif"]

function makeSelection(photo: HTMLCanvasElement): Selection {
  const mask = document.createElement("canvas")
  mask.width = photo.width
  mask.height = photo.height
  return { mask, history: [], edited: false }
}

function getLayerContext(layer: Selection) {
  return layer.mask.getContext("2d", { willReadFrequently: true })!
}

function saveSelection(layer: Selection, context: CanvasRenderingContext2D) {
  layer.edited = true
  layer.history.push(context.getImageData(0, 0, layer.mask.width, layer.mask.height))
  if (layer.history.length > 8) layer.history.shift()
}

export function VehiclePhotoEditor({ vehicleName }: { vehicleName?: string }) {
  const t = useTranslation()
  const input = useRef<HTMLInputElement>(null)
  const preview = useRef<HTMLCanvasElement>(null)
  const layers = useRef<Record<Layer, Selection> | null>(null)
  const selectionModel = useRef<Promise<SelectPanel> | null>(null)
  const currentPhoto = useRef<HTMLCanvasElement | null>(null)
  const uploadVersion = useRef(0)
  const selectionVersion = useRef(0)
  const lastStroke = useRef<PhotoPoint | null>(null)
  const busySelection = useRef(false)
  const drawFrame = useRef(0)
  const [photo, setPhoto] = useState<HTMLCanvasElement>()
  const [category, setCategory] = useState<Category>("wrap")
  const [bodyFilmId, setBodyFilmId] = useState(startFilm.wrap)
  const [trimFilmId, setTrimFilmId] = useState(startFilm.chrome)
  const [tool, setTool] = useState<Tool>("smart")
  const [brushSize, setBrushSize] = useState(24)
  const [original, setOriginal] = useState(false)
  const [highlight, setHighlight] = useState(false)
  const [status, setStatus] = useState<"opening" | "selecting" | null>(null)
  const [error, setError] = useState("")
  const [revision, setRevision] = useState(0)
  const layer: Layer = category === "chrome" ? "trim" : "body"
  const bodyFilm = films.find((entry) => entry.id === bodyFilmId)!
  const trimFilm = films.find((entry) => entry.id === trimFilmId)!
  const selectedFilm = layer === "trim" ? trimFilm : bodyFilm

  function updatePreview() {
    cancelAnimationFrame(drawFrame.current)
    drawFrame.current = requestAnimationFrame(() => setRevision((value) => value + 1))
  }

  useEffect(() => () => {
    currentPhoto.current = null
    uploadVersion.current++
    cancelAnimationFrame(drawFrame.current)
  }, [])

  useEffect(() => {
    const target = preview.current
    if (!target || !photo || !layers.current) return
    const context = target.getContext("2d", { willReadFrequently: true })!
    context.drawImage(photo, 0, 0)
    if (original) return

    const pixels = context.getImageData(0, 0, photo.width, photo.height)
    for (const [region, film] of [["body", bodyFilm], ["trim", trimFilm]] as const) {
      const current = layers.current[region]
      if (!current.edited) continue
      const mask = getLayerContext(current).getImageData(0, 0, photo.width, photo.height).data
      paintSurface(pixels.data, mask, film, paintReference(pixels.data, mask), highlight && region === layer)
    }
    context.putImageData(pixels, 0, 0)
  }, [bodyFilm, highlight, layer, original, photo, revision, trimFilm])

  async function openPhoto(file?: File) {
    if (!file) return
    const version = ++uploadVersion.current
    setError("")
    if ((file.type && !imageTypes.includes(file.type)) || file.size > 20 * 1024 * 1024) {
      setError("Choose a JPEG, PNG, WebP or AVIF photo up to 20 MB.")
      if (status === "opening") setStatus(null)
      return
    }

    setStatus("opening")
    try {
      const next = await readVehiclePhoto(file)
      if (version !== uploadVersion.current) return
      currentPhoto.current = next
      selectionModel.current = null
      selectionVersion.current++
      busySelection.current = false
      lastStroke.current = null
      layers.current = { body: makeSelection(next), trim: makeSelection(next) }
      setPhoto(next)
      setOriginal(false)
      setHighlight(false)
      setError("")
    } catch {
      if (version === uploadVersion.current) setError("This photograph could not be opened.")
    } finally {
      if (version === uploadVersion.current) setStatus(null)
    }
  }

  async function smartSelect(point: PhotoPoint, selection: Selection, source: HTMLCanvasElement) {
    const version = ++selectionVersion.current
    busySelection.current = true
    setStatus("selecting")
    setError("")
    try {
      selectionModel.current ??= import("@/lib/simulator/panel-selection").then((model) => model.preparePanelSelection(source))
      const select = await selectionModel.current
      if (currentPhoto.current !== source || version !== selectionVersion.current) return
      const result = await select(point)
      if (currentPhoto.current !== source || version !== selectionVersion.current) return
      const chosenPixel = (Math.floor(point.y) * source.width + Math.floor(point.x)) * 4 + 3
      if (result.data[chosenPixel] < 128) {
        setError("No panel was found here. Try another point or use the brush.")
        return
      }

      const context = getLayerContext(selection)
      saveSelection(selection, context)
      const combined = context.getImageData(0, 0, source.width, source.height)
      for (let index = 3; index < result.data.length; index += 4) {
        combined.data[index] = Math.max(combined.data[index], result.data[index])
      }
      context.putImageData(combined, 0, 0)
      updatePreview()
    } catch {
      if (currentPhoto.current !== source || version !== selectionVersion.current) return
      selectionModel.current = null
      setError("Smart selection is unavailable. Try again or use the brush.")
    } finally {
      if (currentPhoto.current === source && version === selectionVersion.current) {
        busySelection.current = false
        setStatus((value) => value === "selecting" ? null : value)
      }
    }
  }

  function cancelSelection() {
    selectionVersion.current++
    busySelection.current = false
    setStatus(null)
  }

  function pointOf(event: PointerEvent<HTMLCanvasElement>) {
    const canvas = event.currentTarget
    const rect = canvas.getBoundingClientRect()
    return {
      x: Math.max(0, Math.min(canvas.width - 1, (event.clientX - rect.left) * canvas.width / rect.width)),
      y: Math.max(0, Math.min(canvas.height - 1, (event.clientY - rect.top) * canvas.height / rect.height)),
    }
  }

  function stroke(event: PointerEvent<HTMLCanvasElement>, from: PhotoPoint, to: PhotoPoint, selection: Selection) {
    const context = getLayerContext(selection)
    const radius = brushSize / 2 * selection.mask.width / event.currentTarget.clientWidth
    context.save()
    context.globalCompositeOperation = tool === "erase" ? "destination-out" : "source-over"
    context.beginPath()
    context.arc(to.x, to.y, radius, 0, Math.PI * 2)
    context.fill()
    context.beginPath()
    context.moveTo(from.x, from.y)
    context.lineTo(to.x, to.y)
    context.lineWidth = radius * 2
    context.lineCap = "round"
    context.stroke()
    context.restore()
    updatePreview()
  }

  function startStroke(event: PointerEvent<HTMLCanvasElement>) {
    const selection = layers.current?.[layer]
    if (!photo || !selection || status || busySelection.current || event.button !== 0) return
    const point = pointOf(event)
    setOriginal(false)
    if (tool === "smart") {
      void smartSelect(point, selection, photo)
      return
    }
    const context = getLayerContext(selection)
    saveSelection(selection, context)
    lastStroke.current = point
    event.currentTarget.setPointerCapture(event.pointerId)
    stroke(event, point, point, selection)
  }

  function continueStroke(event: PointerEvent<HTMLCanvasElement>) {
    const selection = layers.current?.[layer]
    if (!lastStroke.current || !selection) return
    const point = pointOf(event)
    stroke(event, lastStroke.current, point, selection)
    lastStroke.current = point
  }

  function undoSelection() {
    const selection = layers.current?.[layer]
    const previous = selection?.history.pop()
    if (selection && previous) {
      getLayerContext(selection).putImageData(previous, 0, 0)
      updatePreview()
    }
  }

  function clearSelection() {
    const selection = layers.current?.[layer]
    if (!selection) return
    const context = getLayerContext(selection)
    saveSelection(selection, context)
    context.clearRect(0, 0, selection.mask.width, selection.mask.height)
    updatePreview()
  }

  return <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(295px,1fr)]">
    <section className="panel min-w-0 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 p-4">
        <h2 className="font-semibold">{vehicleName || t("Your vehicle photo")}</h2>
        <input ref={input} type="file" hidden aria-label={t("Upload vehicle photo")}
          accept={imageTypes.join(",")} onChange={(event) => {
            const file = event.target.files?.[0]
            event.target.value = ""
            void openPhoto(file)
          }} />
        <Button type="button" variant={photo ? "outline" : "default"} onClick={() => input.current?.click()} disabled={status === "opening"}>
          <ImagePlus aria-hidden />{t(photo ? "Change photo" : "Upload vehicle photo")}
        </Button>
      </div>
      {photo ? <div className="relative bg-[#14171d]">
        <canvas ref={preview} width={photo.width} height={photo.height} aria-label={t("Vehicle photo film preview")}
          className="mx-auto block h-auto max-h-[72vh] max-w-full touch-none cursor-crosshair"
          onPointerDown={startStroke} onPointerMove={continueStroke}
          onLostPointerCapture={() => { lastStroke.current = null }} />
      </div> : <div className="grid min-h-60 place-items-center border-y border-border bg-muted/40 p-6 text-center">
        <p className="max-w-sm text-sm text-muted-foreground">{t("Upload a photo where the whole car is visible. Your photo stays in this browser.")}</p>
      </div>}
      <div className="space-y-3 p-4">
        {error && <p role="alert" className="text-sm text-destructive">{t(error)}</p>}
        {status && <div className="flex flex-wrap items-center gap-2">
          <p role="status" className="text-sm text-muted-foreground">{t(status === "opening" ? "Opening photo…" : "Selecting panel… The first selection can take longer.")}</p>
          {status === "selecting" && <Button type="button" variant="ghost" className="h-7" onClick={cancelSelection}>{t("Cancel selection")}</Button>}
        </div>}
        {photo && <>
          <div className="flex flex-wrap gap-2" role="group" aria-label={t("Surface selection")}>
            <Button type="button" variant={tool === "smart" ? "default" : "outline"} aria-pressed={tool === "smart"} onClick={() => setTool("smart")} disabled={Boolean(status)}>
              <ScanLine aria-hidden />{t("Select panel")}
            </Button>
            <Button type="button" variant={tool === "brush" ? "default" : "outline"} aria-pressed={tool === "brush"} onClick={() => setTool("brush")} disabled={Boolean(status)}>
              <Plus aria-hidden />{t("Brush")}
            </Button>
            <Button type="button" variant={tool === "erase" ? "default" : "outline"} aria-pressed={tool === "erase"} onClick={() => setTool("erase")} disabled={Boolean(status)}>
              <Minus aria-hidden />{t("Erase")}
            </Button>
            <Button type="button" variant="outline" onClick={undoSelection} disabled={Boolean(status) || !layers.current?.[layer].history.length}>
              <Undo2 aria-hidden />{t("Undo selection")}
            </Button>
            <Button type="button" variant="ghost" onClick={clearSelection} disabled={Boolean(status) || !layers.current?.[layer].edited}>
              {t("Clear selection")}
            </Button>
          </div>
          {tool !== "smart" && <Field label={t("Brush size")}>
            <input type="range" min={4} max={60} value={brushSize} className="w-full max-w-48" onChange={(event) => setBrushSize(Number(event.target.value))} />
          </Field>}
          <p className="text-sm text-muted-foreground">{t(tool === "smart" ? "Click a panel or trim piece to apply the selected film. Repeat to add more areas." : "Drag on the photo to refine the coverage. Use a smaller brush near edges.")}</p>
          <div className="flex flex-wrap gap-2 border-t border-border pt-3">
            <Button type="button" variant="outline" aria-pressed={original} onClick={() => setOriginal(!original)}>{t(original ? "Show preview" : "Show original")}</Button>
            <Button type="button" variant="outline" aria-pressed={highlight} onClick={() => { setOriginal(false); setHighlight(!highlight) }}>{t(highlight ? "Hide coverage" : "Highlight coverage")}</Button>
            <Button type="button" variant="outline" disabled={Boolean(status)} onClick={() => {
              if (preview.current) exportPreview(preview.current, vehicleName || t("Vehicle photo"), original ? t("Original") : t("Film preview"))
            }}><Download aria-hidden />{t("Download preview")}</Button>
          </div>
        </>}
      </div>
    </section>

    <section className="panel space-y-4 p-4">
      <h2 className="font-semibold">{t("Film catalog")}</h2>
      <div className="flex flex-wrap gap-2" role="group" aria-label={t("Film type")}>
        {(["wrap", "ppf", "chrome"] as const).map((value) => <Button key={value} type="button"
          variant={category === value ? "default" : "outline"} className="px-2.5"
          aria-pressed={category === value} disabled={Boolean(status)} onClick={() => {
            setCategory(value)
            if (value !== "chrome" && bodyFilm.category !== value) setBodyFilmId(startFilm[value])
            setOriginal(false)
          }}>{t(categoryNames[value])}</Button>)}
      </div>
      <Field label={t("Film product")}>
        <select className="control" value={selectedFilm.id} disabled={Boolean(status)} onChange={(event) => {
          if (category === "chrome") setTrimFilmId(event.target.value)
          else setBodyFilmId(event.target.value)
          setOriginal(false)
        }}>
          {films.filter((film) => film.category === category).map((film) =>
            <option key={film.id} value={film.id}>{film.maker} · {film.name}{film.code ? ` (${film.code})` : ""}</option>)}
        </select>
      </Field>
      <div className="flex items-center gap-3 border-t border-border pt-4">
        {selectedFilm.color && <span className="size-10 shrink-0 rounded-lg border border-border" style={{ backgroundColor: selectedFilm.color }} aria-hidden />}
        <div>
          <p className="text-sm font-semibold">{selectedFilm.name}</p>
          <p className="text-xs text-muted-foreground">{selectedFilm.series} · {t(finishLabels[selectedFilm.finish])}</p>
        </div>
      </div>
      <a className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline" href={selectedFilm.source} target="_blank" rel="noreferrer">
        {t("View manufacturer specifications")} <ArrowUpRight className="size-3.5" aria-hidden />
      </a>
      <p className="text-xs text-muted-foreground">{t("On-screen colors are estimates. Check a physical swatch for the final shade.")}</p>
    </section>
  </div>
}
