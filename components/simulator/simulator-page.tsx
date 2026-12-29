import Link from "next/link"
import { ArrowUpRight } from "lucide-react"
import { Heading } from "@/components/records"
import { Button } from "@/components/ui/button"
import { Configurator, type SharedConfiguration } from "@/components/simulator/configurator"
import { jfnetworkDemoUrl, jfnetworkViewerUrl } from "@/lib/simulator/jfnetwork"
import type { VehicleIdentity } from "@/lib/simulator/catalog"
import { getTranslation } from "@/lib/translate-server"

export type SimulatorSearch = SharedConfiguration & { mode?: string; vehicle?: string }

export async function SimulatorPage({ path, search, profile }: {
  path: string
  search: SimulatorSearch
  profile?: VehicleIdentity
}) {
  const t = await getTranslation()
  const showFilms = search.mode === "films" || (search.mode !== "catalog" && (typeof search.model === "string" || Boolean(profile)))
  const viewer = jfnetworkViewerUrl(process.env.JFNETWORK_VIEWER_URL)
  const vehicleQuery = profile && typeof search.vehicle === "string" ? `&vehicle=${encodeURIComponent(search.vehicle)}` : ""

  return <>
    <Heading title={t("Wrap simulator")} description={showFilms
      ? t("Choose a vehicle and compare branded wraps, PPF and trim finishes.")
      : t("Find your vehicle by make, model and generation in the jfnetwork 3D catalog.")} />
    <nav aria-label={t("Simulator views")} className="mb-4 flex flex-wrap gap-2">
      <Button asChild variant={showFilms ? "outline" : "default"}>
        <Link href={`${path}?mode=catalog${vehicleQuery}`} aria-current={showFilms ? undefined : "page"}>{t("3D vehicle catalog")}</Link>
      </Button>
      <Button asChild variant={showFilms ? "default" : "outline"}>
        <Link href={`${path}?mode=films${vehicleQuery}`} aria-current={showFilms ? "page" : undefined}>{t("Wrap and PPF previews")}</Link>
      </Button>
    </nav>
    {showFilms ? <Configurator profile={profile} shared={search} /> : <section className="panel overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5">
        <div>
          <h2 className="font-semibold">{t("3D viewer by jfnetwork")}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{t("The jfnetwork viewer shows factory colors. Film previews are available for the supported vehicles in the wrap simulator.")}</p>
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
