import { getTranslation } from "@/lib/translate-server"
import Link from "next/link"
import { Plus } from "lucide-react"
import { Empty, Heading, Paging, pageSize, readPage } from "@/components/records"
import { Button } from "@/components/ui/button"
import { inspectionStage } from "@/lib/documents/inspection"
import { dateTime } from "@/lib/format"
import { requireStudio } from "@/lib/workspace"

export default async function Inspections({ params, searchParams }: {
  params: Promise<{ studio: string }>
  searchParams: Promise<{ page?: string }>
}) {
  const t = await getTranslation()
  const { studio: slug } = await params
  const { studio, db } = await requireStudio(slug)
  const { page: pageParam } = await searchParams
  const page = readPage(pageParam)
  const start = (page - 1) * pageSize
  const { data, error } = await db.from("inspections").select("id, stage, mileage, signed_by, created_at, vehicles(make, model, plate)")
    .eq("studio_id", studio.id).order("created_at", { ascending: false }).range(start, start + pageSize)
  if (error) throw new Error("Unable to load inspections", { cause: error })

  return <>
    <Heading title={t("Inspections")} description={t("Vehicle condition, damage and photographic evidence.")}
      action={<Button asChild><Link href={`/${slug}/inspections/new`}><Plus />{t("New inspection")}</Link></Button>} />
    <div className="panel overflow-x-auto"><table className="data-table">
      <thead><tr><th>{t("Vehicle")}</th><th>{t("Stage")}</th><th>{t("Mileage")}</th><th>{t("Signed by")}</th><th>{t("Recorded")}</th></tr></thead>
      <tbody>{data.slice(0, pageSize).map((entry) => {
        const vehicle = entry.vehicles as unknown as { make: string; model: string; plate: string | null } | null
        return <tr key={entry.id}>
          <td><Link className="font-medium hover:text-primary hover:underline" href={`/${slug}/inspections/${entry.id}`}>{vehicle?.make} {vehicle?.model} {vehicle?.plate}</Link></td>
          <td>{t(inspectionStage[entry.stage as keyof typeof inspectionStage])}</td><td>{entry.mileage}</td>
          <td>{entry.signed_by}</td><td>{dateTime(entry.created_at, studio.timezone, studio.locale)}</td>
        </tr>
      })}
      {!data.length && <tr><td colSpan={5}><Empty>{t("No vehicle inspections yet.")}</Empty></td></tr>}
      </tbody>
    </table></div>
    <Paging page={page} hasNext={data.length > pageSize} query={new URLSearchParams()} />
  </>
}
