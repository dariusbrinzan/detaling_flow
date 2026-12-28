import { getTranslation } from "@/lib/translate-server"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Download } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Empty, Heading, Section } from "@/components/records"
import { InspectionDiagram } from "@/components/inspection-diagram"
import { inspectionStage, signaturePath, type Inspection } from "@/lib/documents/inspection"
import { dateTime, statusLabel } from "@/lib/format"
import { identifier } from "@/lib/forms"
import { requireStudio } from "@/lib/workspace"
import { CustomerFiles } from "../../files"
import { saveInspection } from "../actions"
import { InspectionForm } from "../inspection-form"

export default async function InspectionPage({ params, searchParams }: {
  params: Promise<{ studio: string; id: string }>
  searchParams: Promise<{ vehicle?: string }>
}) {
  const t = await getTranslation()
  const { studio: slug, id } = await params
  const { db, studio, role } = await requireStudio(slug)
  const back = { href: `/${slug}/inspections`, label: "Inspections" }
  if (id === "new") {
    const { vehicle } = await searchParams
    const { data, error } = await db.from("vehicles").select("id, make, model, plate, mileage").eq("studio_id", studio.id).order("make").order("model")
    if (error) throw new Error("Unable to load vehicles", { cause: error })
    return <><Heading title={t("New vehicle inspection")} back={back} />
      <div className="panel max-w-4xl p-4 sm:p-5">{data.length ?
        <InspectionForm vehicles={data} selected={data.some((entry) => entry.id === vehicle) ? vehicle : undefined} action={saveInspection.bind(null, slug)} />
        : role === "detailer" ? <Empty>{t("No vehicles have been registered.")}</Empty>
          : <Link className="text-sm text-primary hover:underline" href={`/${slug}/vehicles/new`}>{t("Register a vehicle first")}</Link>}</div>
    </>
  }

  if (!identifier.safeParse(id).success) notFound()
  const { data, error } = await db.from("inspections").select("*, vehicles(make, model, plate)").eq("studio_id", studio.id).eq("id", id).maybeSingle()
  if (error) throw new Error("Unable to load vehicle inspection", { cause: error })
  if (!data) notFound()
  const report: Inspection = data
  const car = data.vehicles as { make: string; model: string; plate: string | null } | null

  return <>
    <Heading title={t("{0} inspection", t(inspectionStage[report.stage]).toLowerCase())} description={[car?.make, car?.model, car?.plate].filter(Boolean).join(" · ")} back={back}
      action={<Button asChild variant="outline"><a href={`/${slug}/inspections/${id}/pdf`}><Download />{t("Download report")}</a></Button>} />
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <Section title={t("Vehicle condition")}>
        <p className="mb-2 text-sm">{t("Recorded")}{" "}{dateTime(report.created_at, studio.timezone, studio.locale)}{" "}{t("· Odometer")}{" "}{report.mileage}</p>
        <Link className="text-sm text-primary hover:underline" href={`/${slug}/vehicles/${report.vehicle_id}`}>{t("Vehicle profile")}</Link>
        <InspectionDiagram damage={report.damage} />
        {report.damage.length ? <ol className="list-decimal space-y-2 pl-5 text-sm">{report.damage.map((item, index) => <li key={index}>
          {t(statusLabel(item.type))} · {t(statusLabel(item.severity))} {item.description && `· ${item.description}`}
        </li>)}</ol> : <Empty>{t("No damage marked.")}</Empty>}
      </Section>
      <div className="space-y-4">
        <Section title={t("Checklist and signature")}>
          {report.checklist.length ? <ul className="mb-3 list-disc space-y-1 pl-5 text-sm">{report.checklist.map((item) => <li key={item}>{t(item)}</li>)}</ul> : <Empty>{t("No checklist items marked.")}</Empty>}
          {report.comments && <p className="mb-3 whitespace-pre-wrap text-sm">{report.comments}</p>}
          <p className="text-sm font-medium">{t("Signed by")}{" "}{report.signed_by}</p>
          <svg viewBox="0 0 500 160" aria-label={t("Customer signature")} role="img" className="mt-2 w-full rounded-lg border border-border">
            {report.signature.map((stroke, index) => <path key={index} d={signaturePath(stroke)} fill="none" stroke="currentColor" strokeWidth="2" />)}
          </svg>
        </Section>
        <Section title={report.stage === "check-in" ? t("Before photos") : t("After photos")}>
          <CustomerFiles slug={slug} customer={report.customer_id} vehicle={report.vehicle_id} inspection={report.id} />
        </Section>
      </div>
    </div>
  </>
}
