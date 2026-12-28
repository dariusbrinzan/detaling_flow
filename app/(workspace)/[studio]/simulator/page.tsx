import { Heading } from "@/components/records"
import { WrapStudio } from "@/components/simulator/wrap-studio"
import { identifier } from "@/lib/forms"
import { getTranslation } from "@/lib/translate-server"
import { requireStudio } from "@/lib/workspace"

export default async function StudioSimulator({ params, searchParams }: {
  params: Promise<{ studio: string }>
  searchParams: Promise<{ vehicle?: string }>
}) {
  const [{ studio: slug }, { vehicle: id }, t] = await Promise.all([params, searchParams, getTranslation()])
  const { db, studio } = await requireStudio(slug)
  const result = identifier.safeParse(id)
  const record = result.success
    ? await db.from("vehicles").select("make, model, model_year").eq("studio_id", studio.id).eq("id", result.data).maybeSingle()
    : null
  const vehicle = record?.data
  return <>
    <Heading title={t("Wrap simulator")} description={t("See vinyl colors and blacked-out chrome on a vehicle photo before booking.")} />
    <WrapStudio
      vehicle={vehicle ? { make: vehicle.make, model: vehicle.model, year: vehicle.model_year?.toString() ?? "" } : undefined}
      automatic={Boolean(process.env.OPENAI_API_KEY) && process.env.DETAILFLOW_DEMO_MODE !== "true"}
    />
  </>
}
