import { getTranslation } from "@/lib/translate-server"
import Link from "next/link"
import { Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Empty, Heading, Paging, pageSize, readPage, searchPattern } from "@/components/records"
import { money } from "@/lib/format"
import { requireStudio } from "@/lib/workspace"

export default async function Services({ params, searchParams }: {
  params: Promise<{ studio: string }>
  searchParams: Promise<{ q?: string; status?: string; page?: string }>
}) {
  const t = await getTranslation()
  const { studio: slug } = await params
  const { studio, db, role } = await requireStudio(slug)
  const { q, status = "active", page: pageParam } = await searchParams
  const filter = typeof q === "string" ? q.trim().slice(0, 120) : ""
  const page = readPage(pageParam)
  const start = (page - 1) * pageSize

  let query = db.from("services").select("id, name, description, price_minor, tax_bps, duration_minutes, is_package, archived_at")
    .eq("studio_id", studio.id).order("name").order("id").range(start, start + pageSize)
  if (status === "archived") query = query.not("archived_at", "is", null)
  else if (status !== "all") query = query.is("archived_at", null)
  if (filter) query = query.ilike("name", searchPattern(filter))
  const { data, error } = await query
  if (error) throw new Error("Unable to load services", { cause: error })

  return <>
    <Heading title={t("Services")} description={t("Your detailing catalog, packages and pricing.")}
      action={role !== "detailer" && <Button asChild><Link href={`/${slug}/services/new`}><Plus />{t("New service")}</Link></Button>} />
    <form className="mb-4 flex flex-wrap items-end gap-2">
      <label className="field min-w-48 flex-1 sm:flex-none">{t("Search by name")}<input className="control" name="q" defaultValue={filter} maxLength={120} /></label>
      <label className="field">{t("Status")}<select className="control" name="status" defaultValue={status}>
        <option value="active">{t("Active")}</option><option value="archived">{t("Archived")}</option><option value="all">{t("All services")}</option>
      </select></label>
      <Button variant="outline" className="h-10">{t("Apply")}</Button>
    </form>
    <div className="panel overflow-x-auto">
      <table className="data-table">
        <thead><tr><th>{t("Service")}</th><th>{t("Price before tax")}</th><th>{t("Tax")}</th><th>{t("Duration")}</th><th>{t("Status")}</th></tr></thead>
        <tbody>
          {data.slice(0, pageSize).map((service) => <tr key={service.id}>
            <td><Link className="font-medium hover:text-primary hover:underline" href={`/${slug}/services/${service.id}`}>{service.name}</Link>{service.is_package && <span className="ml-2 text-xs text-muted-foreground">{t("Package")}</span>}
              {service.description && <p className="mt-1 max-w-xs truncate text-xs text-muted-foreground">{service.description}</p>}</td>
            <td className="whitespace-nowrap">{money(service.price_minor, studio.currency, studio.locale)}</td>
            <td>{service.tax_bps / 100}%</td><td>{service.duration_minutes} min</td><td>{service.archived_at ? t("Archived") : t("Active")}</td>
          </tr>)}
          {!data.length && <tr><td colSpan={5}><Empty>{t("No services match this view.")}</Empty></td></tr>}
        </tbody>
      </table>
    </div>
    <Paging page={page} hasNext={data.length > pageSize} query={new URLSearchParams({ q: filter, status })} />
  </>
}
