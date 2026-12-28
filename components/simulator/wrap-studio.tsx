"use client"

import { useEffect, useRef, useState, type ChangeEvent, type MouseEvent } from "react"
import { CarFront, Download, ImagePlus, Paintbrush, ScanLine, Sparkles, Undo2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Field } from "@/components/record-form"
import { useTranslation } from "@/components/language"
import { findMake, findModel, type Catalog, type VehicleIdentity } from "@/lib/simulator/catalog"
import { renderPreview, samplePhoto, type Finish, type Point, type Region, type Surface } from "@/lib/simulator/preview"
import { cn } from "@/lib/utils"

const colors = [
  ["Racing green", "#16493d"], ["Deep blue", "#193661"], ["Burgundy", "#70263a"], ["Pearl white", "#e7e6df"],
  ["Graphite", "#42464e"], ["Copper", "#a0573d"], ["Sand", "#b3a68e"], ["Black", "#16191e"],
] as const
const finishes = ["gloss", "satin", "matte"] as const
const finishLabels = { gloss: "Gloss", satin: "Satin", matte: "Matte" }
const surfaces: Surface[] = ["body", "trim"]
const surfaceLabels = { body: "Body panels", trim: "Chrome trim" }
const emptyVehicle = { make: "", model: "", year: "" }

export function WrapStudio({ vehicle = emptyVehicle, automatic = false }: { vehicle?: VehicleIdentity; automatic?: boolean }) {
  const t = useTranslation()
  const [identity, setIdentity] = useState(vehicle)
  const [catalog, setCatalog] = useState<Catalog | null>(null)
  const [catalogUnavailable, setCatalogUnavailable] = useState(false)
  const [source, setSource] = useState(samplePhoto)
  const [loaded, setLoaded] = useState<HTMLImageElement | null>(null)
  const [body, setBody] = useState(true)
  const [trim, setTrim] = useState(true)
  const [bodyColor, setBodyColor] = useState<string>(colors[0][1])
  const [bodyFinish, setBodyFinish] = useState<Finish>("gloss")
  const [trimFinish, setTrimFinish] = useState<Finish>("satin")
  const [split, setSplit] = useState(0)
  const [surface, setSurface] = useState<Surface>("body")
  const [marking, setMarking] = useState(false)
  const [regions, setRegions] = useState<Region[]>([])
  const [outline, setOutline] = useState<Point[]>([])
  const [zoom, setZoom] = useState(1)
  const [error, setError] = useState("")
  const [generating, setGenerating] = useState(false)
  const [automaticPhoto, setAutomaticPhoto] = useState<string | null>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const pendingRequest = useRef<AbortController | null>(null)
  const uploadVersion = useRef(0)
  const sample = source === samplePhoto
  const chosenMake = findMake(catalog, identity.make)
  const chosenModel = findModel(chosenMake, identity.model)
  const masked = sample || (body && regions.some((region) => region.surface === "body")) || (trim && regions.some((region) => region.surface === "trim"))
  const ready = !!loaded && (body || trim) && masked
  const visual = automaticPhoto ? "Photo render" : "Live preview"

  useEffect(() => {
    const controller = new AbortController()
    fetch("/simulator/vehicles.json", { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error("Vehicle catalog unavailable")
        return response.json()
      })
      .then((data: Catalog) => setCatalog(data))
      .catch(() => { if (!controller.signal.aborted) setCatalogUnavailable(true) })
    return () => controller.abort()
  }, [])

  useEffect(() => {
    let current = true
    const image = new Image()
    image.onload = () => { if (current) setLoaded(image) }
    image.onerror = () => { if (current) setError("This image could not be opened.") }
    image.src = source
    return () => {
      current = false
      if (source.startsWith("blob:")) URL.revokeObjectURL(source)
    }
  }, [source])

  useEffect(() => () => { pendingRequest.current?.abort() }, [])
  useEffect(() => () => { if (automaticPhoto) URL.revokeObjectURL(automaticPhoto) }, [automaticPhoto])

  useEffect(() => {
    if (!loaded || !canvas.current) return
    const frame = requestAnimationFrame(() => {
      if (!canvas.current) return
      renderPreview(canvas.current, loaded, {
        body: body ? { color: bodyColor, finish: bodyFinish } : null,
        trim: trim ? { color: "#14161a", finish: trimFinish } : null,
      }, sample, regions)
    })
    return () => cancelAnimationFrame(frame)
  }, [loaded, sample, regions, body, trim, bodyColor, bodyFinish, trimFinish])

  function invalidateRender() {
    pendingRequest.current?.abort()
    pendingRequest.current = null
    setGenerating(false)
    setAutomaticPhoto(null)
  }

  function changeSource(next: string) {
    invalidateRender()
    setSource(next)
    setLoaded(null)
    setRegions([])
    setOutline([])
    setMarking(next !== samplePhoto)
    setSplit(0)
    setZoom(1)
  }

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ""
    if (!file) return
    const version = ++uploadVersion.current
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 16 * 1024 * 1024) {
      setError("Choose a JPEG, PNG or WebP photo up to 16 MB.")
      return
    }

    try {
      const probe = await createImageBitmap(file)
      const valid = probe.width >= 240 && probe.height >= 240 && probe.width * probe.height <= 40_000_000
      probe.close()
      if (version !== uploadVersion.current) return
      if (!valid) {
        setError("Choose a photo at least 240 × 240 pixels and under 40 megapixels.")
        return
      }
      setError("")
      changeSource(URL.createObjectURL(file))
    } catch {
      if (version === uploadVersion.current) setError("This image could not be opened.")
    }
  }

  function saveOutline() {
    if (outline.length < 3) return
    invalidateRender()
    setRegions([...regions, { surface, points: outline }])
    setOutline([])
    setMarking(false)
    setSplit(0)
  }

  function addPoint(event: MouseEvent<SVGSVGElement>) {
    if (!marking || outline.length >= 100) return
    const bounds = event.currentTarget.getBoundingClientRect()
    setOutline([...outline, [(event.clientX - bounds.left) / bounds.width, (event.clientY - bounds.top) / bounds.height]])
  }

  async function generate() {
    if (!loaded || generating || !(body || trim)) return
    setGenerating(true)
    setError("")
    const controller = new AbortController()
    pendingRequest.current = controller
    try {
      const input = document.createElement("canvas")
      const ratio = Math.min(1, 1500 / Math.max(loaded.naturalWidth, loaded.naturalHeight))
      input.width = Math.round(loaded.naturalWidth * ratio)
      input.height = Math.round(loaded.naturalHeight * ratio)
      const context = input.getContext("2d")
      if (!context) throw new Error("Unsupported canvas")
      context.drawImage(loaded, 0, 0, input.width, input.height)
      const photo = await new Promise<Blob | null>((resolve) => input.toBlob(resolve, "image/jpeg", 0.9))
      if (!photo) throw new Error("Unsupported image")
      const form = new FormData()
      form.set("image", photo, "vehicle.jpg")
      form.set("settings", JSON.stringify({ body, trim, bodyColor, bodyFinish, trimFinish }))
      const response = await fetch("/api/simulator/render", { method: "POST", body: form, signal: controller.signal })
      if (!response.ok) {
        const message = response.status === 429 ? "The rendering limit was reached. Try again later."
          : response.status === 503 ? "Automatic rendering is unavailable." : "The photo could not be rendered. You can still mark surfaces manually."
        setError(message)
        return
      }
      const result = await response.blob()
      if (!controller.signal.aborted) {
        setAutomaticPhoto(URL.createObjectURL(result))
        setMarking(false)
        setSplit(0)
      }
    } catch {
      if (!controller.signal.aborted) setError("The photo could not be rendered. You can still mark surfaces manually.")
    } finally {
      if (pendingRequest.current === controller) {
        pendingRequest.current = null
        setGenerating(false)
      }
    }
  }

  function download() {
    const name = [identity.make, identity.model].filter(Boolean).join("-").replace(/[^\p{L}\p{N}-]+/gu, "-") || "vehicle"
    const anchor = document.createElement("a")
    anchor.href = automaticPhoto ?? canvas.current?.toDataURL("image/png") ?? ""
    anchor.download = `${name}-detailflow.${automaticPhoto ? "webp" : "png"}`
    anchor.click()
  }

  return <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_356px]">
    <section className="panel min-w-0 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border p-3 sm:p-4">
        <div className="flex min-w-0 items-center gap-2 text-sm font-semibold">
          <CarFront className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <span className="truncate">{sample ? t("Demo vehicle") : [identity.make, identity.model, identity.year].filter(Boolean).join(" ") || t("Your vehicle")}</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {!sample && <Button type="button" variant="ghost" onClick={() => { ++uploadVersion.current; setError(""); changeSource(samplePhoto) }}>{t("Use demo photo")}</Button>}
          <Button asChild size="default" variant="outline"><label className="cursor-pointer focus-within:ring-2 focus-within:ring-primary">
            <ImagePlus aria-hidden />{t("Upload photo")}
            <input onChange={upload} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" />
          </label></Button>
        </div>
      </div>
      <div className={cn("bg-[#3c3e42]", marking && zoom > 1 && "max-h-[70vh] overflow-auto")}>
        <div className="relative isolate" style={{ width: `${marking ? zoom * 100 : 100}%` }}>
          {/* The browser keeps the original photo and the pixel preview aligned. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={source} alt={t("Original vehicle photo")} className="block h-auto w-full" width={loaded?.naturalWidth ?? 1536} height={loaded?.naturalHeight ?? 1024} />
          <canvas ref={canvas} className={cn("pointer-events-none absolute inset-0 h-full w-full", (!loaded || marking || !!automaticPhoto) && "invisible")}
            aria-label={t("Live wrap preview")} style={{ clipPath: `inset(0 0 0 ${split}%)` }} />
          {automaticPhoto && !marking && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={automaticPhoto} alt={t("Automatic photo render")} className="pointer-events-none absolute inset-0 h-full w-full object-contain"
              style={{ clipPath: `inset(0 0 0 ${split}%)` }} />
          )}
          {!marking && split > 0 && split < 100 && <div aria-hidden className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow" style={{ left: `${split}%` }} />}
          {marking && <svg viewBox="0 0 1 1" preserveAspectRatio="none" onClick={addPoint}
            className="absolute inset-0 size-full cursor-crosshair" aria-label={t("Trace the surface on the photo")}>
            {[...regions.map((region) => region.points), outline].filter((points) => points.length > 0).map((points, index) =>
              <polyline key={index} points={points.map((point) => point.join(",")).join(" ")}
                fill="rgba(64, 144, 255, .26)" stroke="white" strokeWidth="2" vectorEffect="non-scaling-stroke" />,
            )}
            {outline.map(([x, y], index) => <circle key={index} cx={x} cy={y} r={0.003} fill="white" stroke="#1b65d8" strokeWidth="1" vectorEffect="non-scaling-stroke" />)}
          </svg>}
          {!marking && <span className="absolute bottom-3 left-3 rounded bg-black/70 px-2 py-1 text-xs font-medium text-white">{t(ready || automaticPhoto ? visual : "Original")}</span>}
        </div>
      </div>
      <div className="space-y-3 p-3 sm:p-4">
        {error && <p className="error" role="alert">{t(error)}</p>}
        {marking ? <>
          <p className="text-sm text-muted-foreground">{t("Tap around one panel or trim piece, then close the outline. Add another outline for each separate area.")}</p>
          <div className="flex flex-wrap items-end gap-2">
            <Field label={t("Surface")}><select className="control" value={surface} onChange={(event) => {
              setSurface(event.target.value as Surface)
              setOutline([])
            }}>{surfaces.map((item) => <option key={item} value={item}>{t(surfaceLabels[item])}</option>)}</select></Field>
            <Field label={t("Zoom")}><select className="control" value={zoom} onChange={(event) => setZoom(Number(event.target.value))}>
              {[1, 1.5, 2, 3].map((value) => <option key={value} value={value}>{value}×</option>)}
            </select></Field>
            <Button type="button" onClick={saveOutline} disabled={outline.length < 3}>{t("Close outline")}</Button>
            <Button type="button" variant="outline" aria-label={t("Undo point")} disabled={!outline.length}
              onClick={() => setOutline(outline.slice(0, -1))}><Undo2 /></Button>
            <Button type="button" variant="ghost" onClick={() => {setMarking(false); setOutline([])}}>{t("Cancel")}</Button>
          </div>
        </> : <>
          <div className="flex flex-wrap items-center gap-2">
            {!sample && <Button type="button" variant="outline" onClick={() => setMarking(true)}><ScanLine aria-hidden />{t("Mark a surface")}</Button>}
            {!sample && !!regions.length && <Button type="button" variant="ghost" onClick={() => {
              invalidateRender()
              setRegions(regions.slice(0, -1))
            }}>{t("Undo last surface")}</Button>}
            <Button type="button" variant="outline" className="ml-auto" onClick={download} disabled={!ready && !automaticPhoto}>
              <Download aria-hidden />{t("Download preview")}
            </Button>
          </div>
          <label className="flex items-center gap-3 text-xs font-medium text-muted-foreground">
            <span>{t("Preview")}</span>
            <input aria-label={t("Compare original and preview")} type="range" className="min-w-0 flex-1 accent-primary" min={0} max={100}
              value={split} onChange={(event) => setSplit(Number(event.target.value))} disabled={!ready && !automaticPhoto} />
            <span>{t("Original")}</span>
          </label>
        </>}
      </div>
    </section>
    <aside className="space-y-4">
      <section className="panel space-y-3 p-4">
        <h2 className="font-semibold">{t("Vehicle catalog")}</h2>
        <Field label={t("Make")}><input className="control" list="catalog-makes" value={identity.make} onChange={(event) => {
          setIdentity({ make: event.target.value, model: "", year: "" })
        }} placeholder={t("Search or type a make")} maxLength={70} /></Field>
        <datalist id="catalog-makes">{catalog?.makes.map(([make]) => <option key={make} value={make} />)}</datalist>
        <Field label={t("Model")}><input className="control" list="catalog-models" value={identity.model} onChange={(event) => {
          setIdentity({ ...identity, model: event.target.value, year: "" })
        }} placeholder={t("Search or type a model")} maxLength={85} /></Field>
        <datalist id="catalog-models">{chosenMake?.[1].map(([model]) => <option key={model} value={model} />)}</datalist>
        <Field label={t("Model year")}><input className="control" list="catalog-years" inputMode="numeric" value={identity.year} onChange={(event) => {
          setIdentity({ ...identity, year: event.target.value.replace(/\D/g, "").slice(0, 4) })
        }} placeholder={t("Optional")} /></Field>
        <datalist id="catalog-years">{chosenModel?.[1].map((year) => <option key={year} value={year} />)}</datalist>
        <p className="text-xs text-muted-foreground">
          {t(catalogUnavailable ? "Catalog suggestions are unavailable. You can still enter the vehicle manually."
            : sample ? "The demo photo is a sample. Upload a photo of the selected vehicle for a model-specific preview."
              : "The preview uses this exact photo. Catalog suggestions are optional.")}
        </p>
      </section>
      <section className="panel space-y-4 p-4">
        <h2 className="flex items-center gap-2 font-semibold"><Paintbrush className="size-4 text-muted-foreground" aria-hidden />{t("Finishes")}</h2>
        <div className="space-y-3">
          <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={body} onChange={(event) => { setBody(event.target.checked); invalidateRender() }} />{t("Vinyl wrap")}</label>
          {body && <>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("Wrap colors")}>
              {colors.map(([name, value]) => <button key={value} type="button"
                className={cn("size-8 rounded-full border border-border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary", bodyColor === value && "ring-2 ring-primary ring-offset-2 ring-offset-card")}
                title={t(name)} aria-label={t(name)} aria-pressed={bodyColor === value} onClick={() => {setBodyColor(value); invalidateRender()}} style={{ background: value }} />)}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t("Custom color")}><input className="control max-w-24" type="color" value={bodyColor} onChange={(event) => {setBodyColor(event.target.value); invalidateRender()}} /></Field>
              <Field label={t("Wrap finish")}><select className="control" value={bodyFinish} onChange={(event) => {setBodyFinish(event.target.value as Finish); invalidateRender()}}>
                {finishes.map((finish) => <option key={finish} value={finish}>{t(finishLabels[finish])}</option>)}
              </select></Field>
            </div>
          </>}
        </div>
        <div className="space-y-3 border-t border-border pt-3">
          <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={trim} onChange={(event) => {setTrim(event.target.checked); invalidateRender()}} />{t("Chrome delete")}</label>
          {trim && <Field label={t("Black trim finish")}><select className="control" value={trimFinish} onChange={(event) => {setTrimFinish(event.target.value as Finish); invalidateRender()}}>
            {finishes.map((finish) => <option key={finish} value={finish}>{t(finishLabels[finish])}</option>)}
          </select></Field>}
        </div>
        {automatic && <div className="space-y-2 border-t border-border pt-3">
          <p className="text-xs text-muted-foreground">{t("Automatic rendering sends the selected photo to OpenAI to edit the wrap and trim.")}</p>
          <Button type="button" variant="outline" onClick={generate} disabled={generating || !loaded || (!body && !trim)}>
            <Sparkles aria-hidden />{t(generating ? "Rendering…" : "Render photo automatically")}
          </Button>
        </div>}
      </section>
    </aside>
  </div>
}
