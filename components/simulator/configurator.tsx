"use client"

import dynamic from "next/dynamic"
import { useMemo, useRef, useState } from "react"
import { ArrowUpRight, Check, ChevronDown, Download, Link2, Rotate3D, ScanLine, X } from "lucide-react"
import { useTranslation } from "@/components/language"
import { Field } from "@/components/record-form"
import { Button } from "@/components/ui/button"
import { PhotoPreview } from "./photo-preview"
import { meshCoverage, meshSurfaceNames, modelForProfile, type ConfiguratorVehicle, type Coverage, type MeshSurface, type VehicleIdentity, type ViewAngle } from "@/lib/simulator/catalog"
import { defaultFilmIds, filmCategories, films, finishLabels, type Category, type Film } from "@/lib/simulator/films"
import { configuredFilms, filmLabel, filmSetupFromLink, filmSetupQuery, meshSurfaceFilms, repairFilmSetup, type SharedConfiguration } from "@/lib/simulator/film-configuration"
import type { EditableMeshPart, PartAssignments } from "@/lib/simulator/local-glb"
import { exportPreview } from "@/lib/simulator/preview"
import { cn } from "@/lib/utils"

const MeshPreview = dynamic(() => import("./mesh-preview").then((module) => module.MeshPreview), {
  ssr: false,
  loading: () => <div className="h-full w-full bg-[#252b35]" />,
})

const categoryNames: Record<Category, string> = { wrap: "Vinyl wrap", ppf: "Paint protection film", chrome: "Chrome delete" }
const coverages: Record<Coverage, string> = { full: "Full body", front: "Full front", hood: "Hood only" }
const angleNames: Record<ViewAngle, string> = { front: "Front angle", rear: "Rear angle", side: "Side view" }
const surfaceNames: Record<MeshSurface, string> = {
  body: "Bodywork", hood: "Hood", frontBumper: "Front bumper", frontFenders: "Front fenders",
  mirrors: "Mirror caps", sides: "Side panels", roof: "Roof", tailgate: "Tailgate",
  rearBumper: "Rear bumper", chrome: "Exterior chrome trim",
}

function vehicleSearchText(text: string) {
  return text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "")
}

export function Configurator({ catalog, profile, shared, imported = false }: {
  catalog: readonly ConfiguratorVehicle[]; profile?: VehicleIdentity; shared?: SharedConfiguration; imported?: boolean
}) {
  const t = useTranslation()
  const profileMatch = profile && modelForProfile(profile, catalog)
  const sharedModel = catalog.find((entry) => entry.id === shared?.model)
  const [modelId, setModelId] = useState(sharedModel?.id ?? profileMatch?.id ?? (profile ? "" : catalog[0].id))
  const model = catalog.find((entry) => entry.id === modelId)
  const [initial] = useState(() => filmSetupFromLink(model, shared))
  const [setup, setSetup] = useState(initial.setup)
  const [category, setCategory] = useState(initial.category)
  const film = setup[category]?.film
  const coverage = setup[category]?.coverage ?? "full"
  const [angle, setAngle] = useState<ViewAngle>(() => {
    if (shared?.view === "rear") return "rear"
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
  const [parts, setParts] = useState<EditableMeshPart[]>([])
  const [selectedPart, setSelectedPart] = useState("")
  const [assignments, setAssignments] = useState<PartAssignments>({})
  const [yaw, setYaw] = useState(0)
  const canvas = useRef<HTMLCanvasElement>(null)

  const searchTerms = vehicleSearchText(search.trim()).split(/\s+/)
  const matchingVehicles = catalog.filter((entry) => {
    const label = vehicleSearchText(`${entry.make} ${entry.name} ${entry.generation} ${entry.year}`)
    return searchTerms.every((term) => label.includes(term))
  })
  const selectableVehicles = matchingVehicles.slice(0, 100)
  if (model && !selectableVehicles.includes(model)) selectableVehicles.unshift(model)
  const mappedSurfaces = Object.values(assignments).filter((surface) => surface !== undefined)
  const supportedCoverage = imported ? meshCoverage(mappedSurfaces) : model?.coverage ?? ["full"]
  const coverageOptions = supportedCoverage.includes(coverage) ? supportedCoverage : [...supportedCoverage, coverage]
  const supportsChrome = imported ? mappedSurfaces.includes("chrome") : model?.supportsChrome
  const layers = useMemo(() => configuredFilms(setup), [setup])
  const appliedLayers = imported ? layers.filter((layer) => mappedSurfaces.some((surface) => meshSurfaceFilms([layer], surface).length)) : layers
  const vehicleName = model ? [model.make, model.name].filter(Boolean).join(" ") : ""
  const categoryFilms = useMemo(() => films.filter((item) => item.category === category), [category])
  const makers = [...new Set(categoryFilms.map((item) => item.maker))]
  const displayFilms = categoryFilms.filter((item) => !maker || item.maker === maker)
  const photo = model?.type === "photo" ? model.views[angle === "side" ? "front" : angle] : undefined
  const credit = photo?.credit ?? (model?.type === "mesh" ? model.credit : undefined)

  function setPartSurface(value: MeshSurface | "") {
    if (!selectedPart) return
    setAssignments((current) => ({ ...current, [selectedPart]: value || undefined }))
    setOriginal(false)
  }

  function clearShare() {
    setCopied(false)
    setShareUrl("")
  }

  function changeModel(id: string) {
    const next = catalog.find((entry) => entry.id === id)
    setModelId(id)
    setSetup((current) => repairFilmSetup(current, next))
    setAngle("front")
    setOriginal(false)
    setShowCoverage(false)
    setReady(false)
    clearShare()
    if (!next?.supportsChrome && category === "chrome") {
      setCategory("wrap")
      setMaker("")
    }
  }

  function chooseFilm(next: Film) {
    setSetup((current) => ({
      ...current,
      [next.category]: { film: next, coverage: current[next.category]?.coverage ?? "full" },
    }))
    setOriginal(false)
    clearShare()
  }

  function changeCategory(next: Category) {
    setCategory(next)
    if (setup[next] === undefined) chooseFilm(films.find((item) => item.id === defaultFilmIds[next])!)
    setMaker("")
    setOriginal(false)
    setShowCoverage(false)
    clearShare()
  }

  function removeFilm(removed: Category) {
    setSetup((current) => ({ ...current, [removed]: null }))
    if (removed === category) setShowCoverage(false)
    setOriginal(false)
    clearShare()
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
    url.search = filmSetupQuery(model.id, setup, category, angle).toString()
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
          <h2 className="text-sm font-semibold sm:text-base">{vehicleName || t("Select a vehicle")}</h2>
          {model && <p className="mt-0.5 text-xs text-muted-foreground">{imported ? t("Imported GLB") : `${model.generation} · ${model.year}`}</p>}
        </div>
        {model && <div role="group" aria-label={t("Compare original and preview")} className="flex rounded-lg border border-border p-0.5">
          <Button type="button" variant={original ? "default" : "ghost"} className="h-8 px-3" aria-pressed={original} onClick={() => setOriginal(true)}>{t("Original")}</Button>
          <Button type="button" variant={!original ? "default" : "ghost"} className="h-8 px-3" aria-pressed={!original} onClick={() => setOriginal(false)}>{t("Preview")}</Button>
        </div>}
      </div>
      <div className="relative aspect-[4/3] min-h-55 overflow-hidden bg-[#12151a] sm:aspect-[16/11]"
        style={photo ? { aspectRatio: photo.width / photo.height } : undefined}>
        {model?.type === "mesh" && <MeshPreview key={model.id} model={model} layers={layers} angle={angle} original={original}
          highlightedCategory={showCoverage ? category : undefined} canvas={canvas} onReady={setReady}
          onParts={imported ? setParts : undefined} onPick={imported ? setSelectedPart : undefined}
          assignments={imported ? assignments : undefined} selectedPart={assignments[selectedPart] ? undefined : selectedPart} yaw={yaw} />}
        {photo && <PhotoPreview key={photo.source} view={photo} layers={layers} original={original}
          highlightedCategory={showCoverage ? category : undefined} canvas={canvas} onReady={setReady} />}
        {!model && <div className="grid h-full place-items-center px-6 text-center">
          <p className="text-sm text-white">{profile ? t("A preview is unavailable for {0}. Choose a vehicle from the catalog.", `${profile.make} ${profile.model}`) : t("Choose a vehicle from the catalog.")}</p>
        </div>}
        {model?.type === "mesh" && ready && <span className="pointer-events-none absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-lg bg-black/65 px-2.5 py-1.5 text-xs text-white">
          <Rotate3D className="size-3.5" aria-hidden />{t(imported ? "Click to select · drag to rotate" : "Drag to rotate")}
        </span>}
      </div>
      {model && <div className="space-y-3 p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("Viewing angle")}>
            {(model.type === "mesh" ? ["front", "rear", "side"] as const : ["front", "rear"] as const).map((view) =>
              <Button key={view} type="button" variant={angle === view ? "default" : "outline"} className="h-8 px-2.5" aria-pressed={angle === view} onClick={() => selectAngle(view)}>
                {t(angleNames[view])}
              </Button>,
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {!imported && <Button type="button" variant="outline" className="h-8 px-2.5" onClick={share}>
              {copied ? <Check aria-hidden /> : <Link2 aria-hidden />}{t(copied ? "Link copied" : "Copy link")}
            </Button>}
            <Button type="button" variant="outline" className="h-8 px-2.5" disabled={!ready} onClick={() => {
              if (canvas.current) exportPreview(canvas.current, vehicleName, original || !appliedLayers.length ? t("Original") : appliedLayers.map(({ film: applied }) => filmLabel(applied)).join(" / "), credit)
            }}><Download aria-hidden />{t("Download preview")}</Button>
          </div>
        </div>
        {appliedLayers.length > 0 && <ul aria-label={t("Applied films")} className="flex flex-wrap gap-2">
          {appliedLayers.map(({ film: applied, coverage: area }) => <li key={applied.category} className="flex items-center gap-2 rounded-lg border border-border px-2.5 py-1 text-xs">
            <span>{filmLabel(applied)} · {t(applied.category === "chrome" ? "Exterior chrome trim" : coverages[area])}</span>
            <button type="button" className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
              aria-label={t("Remove {0}", `${t(categoryNames[applied.category])} · ${filmLabel(applied)}`)} onClick={() => removeFilm(applied.category)}><X className="size-3.5" aria-hidden /></button>
          </li>)}
        </ul>}
        {shareUrl && <Field label={t("Configuration link")}><input className="control" value={shareUrl} readOnly onFocus={(event) => event.target.select()} /></Field>}
        {credit && <p className="text-xs text-muted-foreground">
          <a className="hover:underline" href={credit.source} target="_blank" rel="noreferrer">{t("Asset by {0}", credit.author)}</a>{" · "}
          <a className="hover:underline" href={credit.licenseUrl} target="_blank" rel="noreferrer">{credit.license}</a>{" · "}
          {t("Adapted for this preview")}
        </p>}
      </div>}
    </section>
    <aside className="space-y-4">
      {imported ? <section className="panel space-y-3 p-4">
        <h2 className="font-semibold">{t("Assign vehicle surfaces")}</h2>
        <p className="text-sm text-muted-foreground">{t("Click a part of the 3D model or choose it below, then assign its surface. Film applies only to assigned parts.")}</p>
        <Field label={t("Model part")}>
          <select className="control" disabled={!parts.length} value={selectedPart} onChange={(event) => {
            setSelectedPart(event.target.value)
            setOriginal(false)
          }}>
            <option value="">{t("Select a model part")}</option>
            {parts.map((part, index) => <option key={part.id} value={part.id}>
              {part.name || t("Part {0}", index + 1)}{part.materialName ? ` · ${part.materialName}` : ""}
            </option>)}
          </select>
        </Field>
        <Field label={t("Film surface")}>
          <select className="control" disabled={!selectedPart} value={assignments[selectedPart] ?? ""}
            onChange={(event) => setPartSurface(event.target.value as MeshSurface | "")}>
            <option value="">{t("Leave original")}</option>
            {meshSurfaceNames.map((surface) => <option key={surface} value={surface}>{t(surfaceNames[surface])}</option>)}
          </select>
        </Field>
        <Button type="button" variant="outline" disabled={!ready} onClick={() => setYaw((current) => (current + 90) % 360)}>
          <Rotate3D aria-hidden />{t("Adjust front angle")}
        </Button>
      </section> : <section className="panel p-4">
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
      </section>}

      <section className="panel space-y-4 p-4">
        <h2 className="font-semibold">{t("Film catalog")}</h2>
        <div className="grid grid-cols-3 gap-1.5" role="group" aria-label={t("Film type")}>
          {filmCategories.map((item) => <button key={item} type="button"
            disabled={item === "chrome" && !supportsChrome} aria-pressed={category === item}
            onClick={() => changeCategory(item)}
            className={cn("min-h-10 rounded-lg border border-border px-2 py-1.5 text-xs font-medium hover:bg-muted focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-45", category === item && "border-primary/50 bg-primary/10 text-primary dark:text-blue-300")}>
            {item === "ppf" ? "PPF" : t(categoryNames[item])}
          </button>)}
        </div>
        <Field label={t("Film manufacturer")}><select className="control" value={maker} onChange={(event) => setMaker(event.target.value)}>
          <option value="">{t("All manufacturers")}</option>
          {makers.map((value) => <option key={value} value={value}>{value}</option>)}
        </select></Field>
        <div role="group" aria-label={t("Film products")} className="max-h-76 space-y-1.5 overflow-auto p-0.5">
          {displayFilms.map((entry) => <button type="button" key={entry.id} aria-pressed={entry.id === film?.id}
            onClick={() => chooseFilm(entry)}
            className={cn("flex w-full items-center gap-2.5 rounded-lg border border-border p-2.5 text-left text-sm hover:bg-muted/70 focus-visible:outline-2 focus-visible:outline-primary", entry.id === film?.id && "border-primary/70 bg-primary/5")}>
            <span className={cn("size-8 shrink-0 rounded-md border border-black/12 dark:border-white/25", !entry.color && "bg-gradient-to-br from-slate-100 to-slate-400")}
              style={entry.color ? { backgroundColor: entry.color } : undefined} aria-hidden />
            <span className="min-w-0 flex-1">
              <strong className="block leading-tight">{entry.name}</strong>
              <span className="mt-1 block text-xs text-muted-foreground">{entry.maker} · {entry.code ?? entry.series} · {t(finishLabels[entry.finish])}</span>
            </span>
            {entry.id === film?.id && <Check className="size-4 shrink-0 text-primary" aria-hidden />}
          </button>)}
        </div>
        <div className="border-t border-border pt-3">
          {category !== "chrome" ? <Field label={t("Film coverage")}>
            <select className="control" value={coverage} disabled={!film || !model || coverageOptions.length < 2}
              onChange={(event) => {
                const value = event.target.value as Coverage
                if (film) setSetup((current) => ({ ...current, [category]: { film, coverage: value } }))
                if (value === "hood" && model?.type === "photo") selectAngle("front")
                setOriginal(false)
                setCopied(false)
                setShareUrl("")
              }}>
              {coverageOptions.map((entry) => <option key={entry} value={entry}>{t(coverages[entry as Coverage])}</option>)}
            </select>
          </Field> : <p className="text-sm text-muted-foreground">{t("Mapped exterior chrome trim")}</p>}
          <button type="button" disabled={!model || !film} aria-pressed={showCoverage}
            onClick={() => {setOriginal(false); setShowCoverage(!showCoverage)}}
            className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline disabled:opacity-45">
            <ScanLine className="size-4" aria-hidden />{t(showCoverage ? "Hide coverage" : "Highlight coverage")}
          </button>
        </div>
        <div className="space-y-2 border-t border-border pt-3">
          {film && <a href={film.source} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline">
            {t("View manufacturer specifications")} <ArrowUpRight className="size-3.5" aria-hidden />
          </a>}
          <p className="text-xs leading-relaxed text-muted-foreground">{t("On-screen colors are estimates. Check a physical swatch for the final shade.")}</p>
        </div>
      </section>
    </aside>
  </div>
}
