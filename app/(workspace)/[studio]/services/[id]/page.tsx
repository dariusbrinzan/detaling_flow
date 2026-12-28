import { notFound } from "next/navigation"
import { Heading } from "@/components/records"
import { RecordForm } from "@/components/record-form"
import { identifier } from "@/lib/forms"
import { money } from "@/lib/format"
import { requireStudio } from "@/lib/workspace"
import { archiveService, saveService } from "../../crm-actions"
import { ServiceForm } from "../../crm-forms"

export default async function Service({ params }: { params: Promise<{ studio: string; id: string }> }) {
  const { studio: slug, id } = await params
  const { studio, db, role } = await requireStudio(slug)
  const back = { href: `/${slug}/services`, label: "Services" }
  if (id === "new") {
    if (role === "detailer") notFound()
    return <><Heading title="New service" back={back} />
      <div className="panel max-w-2xl p-5"><ServiceForm action={saveService.bind(null, slug, null)} currency={studio.currency} vat={studio.vat_bps} /></div></>
  }
  if (!identifier.safeParse(id).success) notFound()
  const { data, error } = await db.from("services").select("*").eq("studio_id", studio.id).eq("id", id).maybeSingle()
  if (error) throw new Error("Unable to load the service", { cause: error })
  if (!data) notFound()

  return <><Heading title={data.name} description={data.archived_at ? "Archived service" : undefined} back={back} />
    <div className="panel max-w-2xl space-y-4 p-5">
      {role === "detailer" ? <dl className="space-y-2 text-sm">
        <div><dt className="text-muted-foreground">Description</dt><dd className="whitespace-pre-wrap">{data.description || "—"}</dd></div>
        <div><dt className="text-muted-foreground">Price before tax</dt><dd>{money(data.price_minor, studio.currency, studio.locale)}</dd></div>
        <div><dt className="text-muted-foreground">Tax rate</dt><dd>{data.tax_bps / 100}%</dd></div>
        <div><dt className="text-muted-foreground">Duration</dt><dd>{data.duration_minutes} min</dd></div>
      </dl> : <>
        <ServiceForm record={data} action={saveService.bind(null, slug, id)} currency={studio.currency} vat={studio.vat_bps} />
        <RecordForm compact action={archiveService.bind(null, slug, id, !data.archived_at)} label={data.archived_at ? "Restore service" : "Archive service"} />
      </>}
    </div>
  </>
}
