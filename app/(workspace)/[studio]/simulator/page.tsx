import { SimulatorPage, type SimulatorSearch } from "@/components/simulator/simulator-page"
import { identifier } from "@/lib/forms"
import { requireStudio } from "@/lib/workspace"

export default async function StudioSimulator({ params, searchParams }: {
  params: Promise<{ studio: string }>
  searchParams: Promise<SimulatorSearch>
}) {
  const [{ studio: slug }, search] = await Promise.all([params, searchParams])
  const { db, studio } = await requireStudio(slug)
  const result = identifier.safeParse(search.vehicle)
  const record = result.success
    ? await db.from("vehicles").select("make, model, model_year").eq("studio_id", studio.id).eq("id", result.data).maybeSingle()
    : null
  const vehicle = record?.data
  return <SimulatorPage
    path={`/${slug}/simulator`}
    profile={vehicle ? { make: vehicle.make, model: vehicle.model, year: vehicle.model_year } : undefined}
    search={search}
  />
}
