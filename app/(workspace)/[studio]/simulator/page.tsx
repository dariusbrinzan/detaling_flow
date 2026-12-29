import { Heading } from "@/components/records"
import { Configurator, type SharedConfiguration } from "@/components/simulator/configurator"
import { identifier } from "@/lib/forms"
import { getTranslation } from "@/lib/translate-server"
import { requireStudio } from "@/lib/workspace"

export default async function StudioSimulator({ params, searchParams }: {
  params: Promise<{ studio: string }>
  searchParams: Promise<SharedConfiguration & { vehicle?: string }>
}) {
  const [{ studio: slug }, shared, t] = await Promise.all([params, searchParams, getTranslation()])
  const { db, studio } = await requireStudio(slug)
  const result = identifier.safeParse(shared.vehicle)
  const record = result.success
    ? await db.from("vehicles").select("make, model, model_year").eq("studio_id", studio.id).eq("id", result.data).maybeSingle()
    : null
  const vehicle = record?.data
  return <>
    <Heading title={t("Wrap simulator")} description={t("Choose a vehicle and compare branded wraps, PPF and trim finishes.")} />
    <Configurator
      profile={vehicle ? { make: vehicle.make, model: vehicle.model, year: vehicle.model_year } : undefined}
      shared={shared}
    />
  </>
}
