import { getTranslation } from "@/lib/translate-server"
import { notFound } from "next/navigation"
import { Heading } from "@/components/records"
import { RecordForm } from "@/components/record-form"
import { identifier } from "@/lib/forms"
import { money } from "@/lib/format"
import { requireStudio } from "@/lib/workspace"
import { archiveService, saveService } from "../../crm-actions"
import { ServiceForm } from "../../crm-forms"

export default async function Service({ params }: { params: Promise<{ studio: string; id: string }> }) {
  const t = await getTranslation()
  const { studio: slug, id } = await params
  const { studio, db, role } = await requireStudio(slug)
  const back = { href: `/${slug}/services`, label: "Services" }
  const [{ data: catalog, error: catalogError }, { data: membership, error: membershipError }] = await Promise.all([
    db.from("services").select("id, name, archived_at").eq("studio_id", studio.id).eq("is_package", false).order("name"),
    id === "new" || !identifier.safeParse(id).success ? Promise.resolve({ data: [], error: null }) :
      db.from("service_package_items").select("service_id").eq("studio_id", studio.id).eq("package_id", id),
  ])
  if (catalogError || membershipError) throw new Error("Unable to load package options", { cause: catalogError || membershipError })
  const components = (membership ?? []).map((item) => item.service_id)
  const options = (catalog ?? []).filter((entry) => entry.id !== id && (!entry.archived_at || components.includes(entry.id)))

  if (id === "new") {
    if (role === "detailer") notFound()
    return <><Heading title={t("New service")} back={back} />
      <div className="panel max-w-2xl p-5"><ServiceForm action={saveService.bind(null, slug, null)} currency={studio.currency} vat={studio.vat_bps} options={options} components={components} /></div></>
  }
  if (!identifier.safeParse(id).success) notFound()
  const { data, error } = await db.from("services").select("*").eq("studio_id", studio.id).eq("id", id).maybeSingle()
  if (error) throw new Error("Unable to load the service", { cause: error })
  if (!data) notFound()

  return <><Heading title={data.name} description={data.archived_at ? t("Archived service") : undefined} back={back} />
    <div className="panel max-w-2xl space-y-4 p-5">
      {role === "detailer" ? <dl className="space-y-2 text-sm">
        {data.is_package && <div><dt className="text-muted-foreground">{t("Included services")}</dt><dd>{options.filter((item) => components.includes(item.id)).map((item) => item.name).join(", ")}</dd></div>}
        <div><dt className="text-muted-foreground">{t("Description")}</dt><dd className="whitespace-pre-wrap">{data.description || "—"}</dd></div>
        <div><dt className="text-muted-foreground">{t("Price before tax")}</dt><dd>{money(data.price_minor, studio.currency, studio.locale)}</dd></div>
        <div><dt className="text-muted-foreground">{t("Tax rate")}</dt><dd>{data.tax_bps / 100}%</dd></div>
        <div><dt className="text-muted-foreground">{t("Duration")}</dt><dd>{data.duration_minutes} min</dd></div>
      </dl> : <>
        <ServiceForm record={data} action={saveService.bind(null, slug, id)} currency={studio.currency} vat={studio.vat_bps} options={options} components={components} />
        <RecordForm compact action={archiveService.bind(null, slug, id, !data.archived_at)} label={data.archived_at ? t("Restore service") : t("Archive service")} />
      </>}
    </div>
  </>
}
