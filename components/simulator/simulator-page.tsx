import Link from "next/link"
import { ArrowUpRight } from "lucide-react"
import { LocalMeshConfigurator } from "@/components/simulator/local-mesh-configurator"
import { VehiclePhotoEditor } from "@/components/simulator/vehicle-photo-editor"
import { Heading } from "@/components/records"
import { Button } from "@/components/ui/button"
import { Configurator } from "@/components/simulator/configurator"
import type { SharedConfiguration } from "@/lib/simulator/film-configuration"
import { jfnetworkDemoUrl, jfnetworkViewerUrl } from "@/lib/simulator/jfnetwork"
import { modelForProfile, type VehicleIdentity } from "@/lib/simulator/catalog"
import { vehicleCatalog } from "@/lib/simulator/mesh-catalog-server"
import { getTranslation } from "@/lib/translate-server"

export type SimulatorSearch = SharedConfiguration & { mode?: string; vehicle?: string }

export async function SimulatorPage({ path, search, profile }: {
  path: string
  search: SimulatorSearch
  profile?: VehicleIdentity
}) {
  const [t, catalog] = await Promise.all([
    getTranslation(),
    search.mode === "catalog" || search.mode === "photo" || search.mode === "import" || (!profile && !search.model && search.mode !== "films")
      ? Promise.resolve([]) : vehicleCatalog(),
  ])
  const profileMatch = profile && modelForProfile(profile, catalog)
  const mode = search.mode === "catalog" || search.mode === "films" || search.mode === "photo" || search.mode === "import"
    ? search.mode
    : typeof search.model === "string" || profileMatch ? "films" : "photo"
  const showFilms = mode === "films"
  const showPhoto = mode === "photo"
  const showImport = mode === "import"
  const vehicleName = profile ? `${profile.make} ${profile.model}` : undefined
  const viewer = jfnetworkViewerUrl(process.env.JFNETWORK_VIEWER_URL)
  const vehicleQuery = profile && typeof search.vehicle === "string" ? `&vehicle=${encodeURIComponent(search.vehicle)}` : ""

  return <>
    <Heading title={t("Wrap simulator")} description={showFilms
      ? t("Choose a vehicle and compare branded wraps, PPF and trim finishes.")
      : showPhoto ? t("Preview wrap, paint protection film and chrome delete on a photo of your own car.")
      : showImport ? t("Import a GLB of your vehicle and choose which surfaces to wrap.")
      : t("Find your vehicle by make, model and generation in the jfnetwork 3D catalog.")} />
    <nav aria-label={t("Simulator views")} className="mb-4 flex flex-wrap gap-2">
      <Button asChild variant={showPhoto ? "default" : "outline"}>
        <Link href={`${path}?mode=photo${vehicleQuery}`} aria-current={showPhoto ? "page" : undefined}>{t("Wrap your photo")}</Link>
      </Button>
      <Button asChild variant={showFilms ? "default" : "outline"}>
        <Link href={`${path}?mode=films${vehicleQuery}`} aria-current={showFilms ? "page" : undefined}>{t("Ready-to-wrap models")}</Link>
      </Button>
      <Button asChild variant={showImport ? "default" : "outline"}>
        <Link href={`${path}?mode=import${vehicleQuery}`} aria-current={showImport ? "page" : undefined}>{t("Import 3D model")}</Link>
      </Button>
      <Button asChild variant={mode === "catalog" ? "default" : "outline"}>
        <Link href={`${path}?mode=catalog${vehicleQuery}`} aria-current={mode === "catalog" ? "page" : undefined}>{t("3D vehicle catalog")}</Link>
      </Button>
    </nav>
    {showPhoto ? <VehiclePhotoEditor vehicleName={vehicleName} />
      : showImport ? <LocalMeshConfigurator vehicleName={vehicleName} />
      : showFilms ? <Configurator catalog={catalog} shared={search} profile={profileMatch ? profile : undefined} />
      : <section className="panel overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5">
        <div>
          <h2 className="font-semibold">{t("3D viewer by jfnetwork")}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{t("The jfnetwork viewer shows factory colors. To apply a film, use a photo of your car or choose a ready-to-wrap model.")}</p>
        </div>
        <Button asChild variant={viewer ? "outline" : "default"}>
          <a href={viewer ?? jfnetworkDemoUrl} target="_blank" rel="noreferrer">
            {t(viewer ? "Open viewer in a new tab" : "Open the jfnetwork demo")} <ArrowUpRight aria-hidden />
          </a>
        </Button>
      </div>
      {viewer && <iframe
        title={t("jfnetwork 3D vehicle catalog")}
        src={viewer}
        referrerPolicy="origin"
        allow="fullscreen"
        sandbox="allow-scripts allow-same-origin allow-forms"
        className="block h-[max(820px,85vh)] w-full border-0 border-t border-border bg-white"
      />}
    </section>}
  </>
}
