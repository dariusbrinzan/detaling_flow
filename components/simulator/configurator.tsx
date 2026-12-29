"use client"

import dynamic from "next/dynamic"
import { useMemo, useRef, useState } from "react"
import { ArrowUpRight, Check, ChevronDown, Download, Link2, Rotate3D, ScanLine } from "lucide-react"
import { useTranslation } from "@/components/language"
import { Field } from "@/components/record-form"
import { Button } from "@/components/ui/button"
import { PhotoPreview } from "./photo-preview"
import { modelForProfile, type ConfiguratorVehicle, type Coverage, type VehicleIdentity, type ViewAngle } from "@/lib/simulator/catalog"
import { films, finishLabels, type Category } from "@/lib/simulator/films"
import { exportPreview } from "@/lib/simulator/preview"
import { cn } from "@/lib/utils"

const MeshPreview = dynamic(() => import("./mesh-preview").then((module) => module.MeshPreview), {
  ssr: false,
  loading: () => <div className="h-full w-full bg-[#252b35]" />,
})

const categories: { id: Category; label: string }[] = [
  { id: "wrap", label: "Vinyl wrap" }, { id: "ppf", label: "Paint protection film" }, { id: "chrome", label: "Chrome delete" },
]
const coverages: Record<Coverage, string> = { full: "Full body", front: "Full front", hood: "Hood only" }
const angleNames: Record<ViewAngle, string> = { front: "Front angle", rear: "Rear angle", side: "Side view" }
const categoryStart = { wrap: "3m-g217", ppf: "xpel-ultimate", chrome: "trim-3m-g12" } satisfies Record<Category, string>
function vehicleSearchText(text: string) {
  return text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "")
}

export type SharedConfiguration = { model?: string; film?: string; coverage?: string; view?: string }

export function Configurator({ catalog, profile, shared }: { catalog: readonly ConfiguratorVehicle[]; profile?: VehicleIdentity; shared?: SharedConfiguration }) {
  const t = useTranslation()
  const profileMatch = profile && modelForProfile(profile, catalog)
  const sharedModel = catalog.find((entry) => entry.id === shared?.model)
  const [modelId, setModelId] = useState(sharedModel?.id ?? profileMatch?.id ?? (profile ? "" : catalog[0].id))
  const model = catalog.find((entry) => entry.id === modelId)
  const enabledFilm = films.find((entry) => entry.id === shared?.film && (entry.category !== "chrome" || model?.supportsChrome))
  const [filmId, setFilmId] = useState(enabledFilm?.id ?? categoryStart.wrap)
  const film = films.find((entry) => entry.id === filmId)!
  const [coverage, setCoverage] = useState<Coverage>(model?.coverage.find((item) => item === shared?.coverage) ?? "full")
  const [angle, setAngle] = useState<ViewAngle>(() => {
    if (shared?.view === "rear" && (coverage !== "hood" || model?.type === "mesh" || enabledFilm?.category === "chrome")) return "rear"
    if (shared?.view === "side" && model?.type === "mesh") return "side"
    return "front"
  })
  const [search, setSearch] = useState("")
  const [maker, setMaker] = useState("")
  const [original, setOriginal] = useState(false)
  const [showCoverage, setShowCoverage] = useState(false)
  const [ready, setReady] = useState(false)
  const [copied, setCopied] = useState(false)
  const [shareUrl, setShareUrl] = useState("")
  const canvas = useRef<HTMLCanvasElement>(null)

  const searchTerms = vehicleSearchText(search.trim()).split(/\s+/)
  const matchingVehicles = catalog.filter((entry) => {
    const label = vehicleSearchText(`${entry.make} ${entry.name} ${entry.generation} ${entry.year}`)
    return searchTerms.every((term) => label.includes(term))
  })
  const selectableVehicles = matchingVehicles.slice(0, 100)
  if (model && !selectableVehicles.includes(model)) selectableVehicles.unshift(model)
  const categoryFilms = useMemo(() => films.filter((item) => item.category === film.category), [film.category])
  const makers = [...new Set(categoryFilms.map((item) => item.maker))]
  const displayFilms = categoryFilms.filter((item) => !maker || item.maker === maker)
  const photo = model?.type === "photo" ? model.views[angle === "side" ? "front" : angle] : undefined
  const credit = photo?.credit ?? (model?.type === "mesh" ? model.credit : undefined)

  function changeModel(id: string) {
    const next = catalog.find((entry) => entry.id === id)
    setModelId(id)
    setAngle("front")
    setCoverage("full")
    setOriginal(false)
    setShowCoverage(false)
    setReady(false)
    setCopied(false)
    setShareUrl("")
    if (!next?.supportsChrome && film.category === "chrome") {
      setFilmId(categoryStart.wrap)
      setMaker("")
    }
  }

  function changeCategory(category: Category) {
    setFilmId(categoryStart[category])
    setCoverage("full")
    setMaker("")
    setOriginal(false)
    setShowCoverage(false)
    setCopied(false)
    setShareUrl("")
  }

  function selectAngle(next: ViewAngle) {
    if (angle === next) return
    if (model?.type === "photo") setReady(false)
    setAngle(next)
    setCopied(false)
    setShareUrl("")
  }

  async function share() {
    if (!model) return
    const url = new URL("/simulator", window.location.origin)
    url.search = new URLSearchParams({ model: model.id, film: film.id, coverage, view: angle }).toString()
    try {
      await navigator.clipboard.writeText(url.toString())
      setCopied(true)
      setShareUrl("")
    } catch {
      setShareUrl(url.toString())
    }
  }

  return <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.9fr)_minmax(330px,1fr)]">
    <section className="panel min-w-0 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-3 sm:p-4">
        <div>
          <h2 className="text-sm font-semibold sm:text-base">{model ? `${model.make} ${model.name}` : t("Select a vehicle")}</h2>
          {model && <p className="mt-0.5 text-xs text-muted-foreground">{model.generation} · {model.year}</p>}
        </div>
        {model && <div role="group" aria-label={t("Compare original and preview")} className="flex rounded-lg border border-border p-0.5">
          <Button type="button" variant={original ? "default" : "ghost"} className="h-8 px-3" aria-pressed={original} onClick={() => setOriginal(true)}>{t("Original")}</Button>
          <Button type="button" variant={!original ? "default" : "ghost"} className="h-8 px-3" aria-pressed={!original} onClick={() => setOriginal(false)}>{t("Preview")}</Button>
        </div>}
      </div>
      <div className="relative aspect-[4/3] min-h-55 overflow-hidden bg-[#12151a] sm:aspect-[16/11]"
        style={photo ? { aspectRatio: photo.width / photo.height } : undefined}>
        {model?.type === "mesh" && <MeshPreview key={model.id} model={model} film={film} coverage={coverage} angle={angle} original={original}
          showCoverage={showCoverage} canvas={canvas} onReady={setReady} />}
        {photo && <PhotoPreview key={photo.source} view={photo} film={film} coverage={coverage} original={original}
          showCoverage={showCoverage} canvas={canvas} onReady={setReady} />}
        {!model && <div className="grid h-full place-items-center px-6 text-center">
          <p className="text-sm text-white">{profile ? t("A preview is unavailable for {0}. Choose a vehicle from the catalog.", `${profile.make} ${profile.model}`) : t("Choose a vehicle from the catalog.")}</p>
        </div>}
        {model?.type === "mesh" && ready && <span className="pointer-events-none absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-lg bg-black/65 px-2.5 py-1.5 text-xs text-white">
          <Rotate3D className="size-3.5" aria-hidden />{t("Drag to rotate")}
        </span>}
      </div>
      {model && <div className="space-y-3 p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("Viewing angle")}>
            {(model.type === "mesh" ? ["front", "rear", "side"] as const : ["front", "rear"] as const).map((view) =>
              <Button key={view} type="button" variant={angle === view ? "default" : "outline"} className="h-8 px-2.5" aria-pressed={angle === view} disabled={view === "rear" && model.type === "photo" && coverage === "hood" && film.category !== "chrome"} onClick={() => selectAngle(view)}>
                {t(angleNames[view])}
              </Button>,
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Button type="button" variant="outline" className="h-8 px-2.5" onClick={share}>
              {copied ? <Check aria-hidden /> : <Link2 aria-hidden />}{t(copied ? "Link copied" : "Copy link")}
            </Button>
            <Button type="button" variant="outline" className="h-8 px-2.5" disabled={!ready || !credit} onClick={() => {
              if (canvas.current && credit) exportPreview(canvas.current, `${model.make} ${model.name}`, original ? t("Original") : `${film.maker} ${film.code ?? film.name}`, credit)
            }}><Download aria-hidden />{t("Download preview")}</Button>
          </div>
        </div>
        {shareUrl && <Field label={t("Configuration link")}><input className="control" value={shareUrl} readOnly onFocus={(event) => event.target.select()} /></Field>}
        {credit && <p className="text-xs text-muted-foreground">
          <a className="hover:underline" href={credit.source} target="_blank" rel="noreferrer">{t("Asset by {0}", credit.author)}</a>{" · "}
          <a className="hover:underline" href={credit.licenseUrl} target="_blank" rel="noreferrer">{credit.license}</a>{" · "}
          {t("Adapted for this preview")}
        </p>}
      </div>}
    </section>
    <aside className="space-y-4">
      <section className="panel p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-semibold">{t("Vehicle catalog")}</h2>
          <span className="text-xs text-muted-foreground">{t("{0} vehicles", catalog.length)}</span>
        </div>
        {catalog.length > 3 && <div className="mb-3">
          <Field label={t("Search configured vehicles")}>
            <input type="search" className="control" value={search} onChange={(event) => setSearch(event.target.value)} />
          </Field>
        </div>}
        <div className="relative">
          <Field label={t("Vehicle")}>
            <select className="control appearance-none pr-9" value={modelId} onChange={(event) => changeModel(event.target.value)}>
              {!model && <option value="">{t("Select a vehicle")}</option>}
              {selectableVehicles.map((entry) => <option key={entry.id} value={entry.id}>{entry.make} {entry.name} · {entry.generation} · {entry.year}</option>)}
            </select>
          </Field>
          <ChevronDown className="pointer-events-none absolute bottom-3 right-3 size-4 text-muted-foreground" aria-hidden />
        </div>
        {!matchingVehicles.length && <p className="mt-2 text-sm text-muted-foreground" role="status">{t("No configured models match this search.")}</p>}
        {matchingVehicles.length > 100 && <p className="mt-2 text-xs text-muted-foreground">{t("Search to narrow down {0} matching vehicles.", matchingVehicles.length)}</p>}
      </section>

      <section className="panel space-y-4 p-4">
        <h2 className="font-semibold">{t("Film catalog")}</h2>
        <div className="grid grid-cols-3 gap-1.5" role="group" aria-label={t("Film type")}>
          {categories.map((category) => <button key={category.id} type="button"
            disabled={category.id === "chrome" && !model?.supportsChrome} aria-pressed={film.category === category.id}
            onClick={() => changeCategory(category.id)}
            className={cn("min-h-10 rounded-lg border border-border px-2 py-1.5 text-xs font-medium hover:bg-muted focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-45", film.category === category.id && "border-primary/50 bg-primary/10 text-primary dark:text-blue-300")}>
            {category.id === "ppf" ? "PPF" : t(category.label)}
          </button>)}
        </div>
        <Field label={t("Film manufacturer")}><select className="control" value={maker} onChange={(event) => setMaker(event.target.value)}>
          <option value="">{t("All manufacturers")}</option>
          {makers.map((value) => <option key={value} value={value}>{value}</option>)}
        </select></Field>
        <div role="group" aria-label={t("Film products")} className="max-h-76 space-y-1.5 overflow-auto p-0.5">
          {displayFilms.map((entry) => <button type="button" key={entry.id} aria-pressed={entry.id === film.id}
            onClick={() => {setFilmId(entry.id); setOriginal(false); setCopied(false); setShareUrl("")}}
            className={cn("flex w-full items-center gap-2.5 rounded-lg border border-border p-2.5 text-left text-sm hover:bg-muted/70 focus-visible:outline-2 focus-visible:outline-primary", entry.id === film.id && "border-primary/70 bg-primary/5")}>
            <span className={cn("size-8 shrink-0 rounded-md border border-black/12 dark:border-white/25", !entry.color && "bg-gradient-to-br from-slate-100 to-slate-400")}
              style={entry.color ? { backgroundColor: entry.color } : undefined} aria-hidden />
            <span className="min-w-0 flex-1">
              <strong className="block leading-tight">{entry.name}</strong>
              <span className="mt-1 block text-xs text-muted-foreground">{entry.maker} · {entry.code ?? entry.series} · {t(finishLabels[entry.finish])}</span>
            </span>
            {entry.id === film.id && <Check className="size-4 shrink-0 text-primary" aria-hidden />}
          </button>)}
        </div>
        <div className="border-t border-border pt-3">
          {film.category !== "chrome" ? <Field label={t("Film coverage")}>
            <select className="control" value={coverage} disabled={!model || model.coverage.length < 2}
              onChange={(event) => {
                const value = event.target.value as Coverage
                setCoverage(value)
                if (value === "hood" && model?.type === "photo") selectAngle("front")
                setOriginal(false)
                setCopied(false)
                setShareUrl("")
              }}>
              {(model?.coverage ?? ["full"]).map((entry) => <option key={entry} value={entry}>{t(coverages[entry as Coverage])}</option>)}
            </select>
          </Field> : <p className="text-sm text-muted-foreground">{t("Mapped exterior chrome trim")}</p>}
          <button type="button" disabled={!model} aria-pressed={showCoverage}
            onClick={() => {setOriginal(false); setShowCoverage(!showCoverage)}}
            className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline disabled:opacity-45">
            <ScanLine className="size-4" aria-hidden />{t(showCoverage ? "Hide coverage" : "Highlight coverage")}
          </button>
        </div>
        <div className="space-y-2 border-t border-border pt-3">
          <a href={film.source} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline">
            {t("View manufacturer specifications")} <ArrowUpRight className="size-3.5" aria-hidden />
          </a>
          <p className="text-xs leading-relaxed text-muted-foreground">{t("On-screen colors are estimates. Check a physical swatch for the final shade.")}</p>
        </div>
      </section>
    </aside>
  </div>
}
