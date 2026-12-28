import { getTranslation } from "@/lib/translate-server"
import Link from "next/link"
import { Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Empty, Heading, Paging, pageSize, readPage, searchPattern } from "@/components/records"
import { requireStudio } from "@/lib/workspace"

export default async function Customers({ params, searchParams }: {
  params: Promise<{ studio: string }>
  searchParams: Promise<{ q?: string; status?: string; by?: string; page?: string }>
}) {
  const t = await getTranslation()
  const { studio: slug } = await params
  const { studio, db, role } = await requireStudio(slug)
  const { q = "", by, status = "active", page: pageParam } = await searchParams
  const filter = typeof q === "string" ? q.trim().slice(0, 120) : ""
  const column = by === "email" || by === "phone" ? by : "full_name"
  const page = readPage(pageParam)
  const start = (page - 1) * pageSize

  let query = db.from("customers").select("id, full_name, email, phone, archived_at, vehicles(count)")
    .eq("studio_id", studio.id).order("full_name").order("id").range(start, start + pageSize)
  if (status === "archived") query = query.not("archived_at", "is", null)
  else if (status !== "all") query = query.is("archived_at", null)
  if (filter) query = query.ilike(column, searchPattern(filter))
  const { data, error } = await query
  if (error) throw new Error("Unable to load customers", { cause: error })

  return <>
    <Heading title={t("Customers")} description={t("Customer records, vehicles and service history.")}
      action={role !== "detailer" && <Button asChild><Link href={`/${slug}/customers/new`}><Plus />{t("New customer")}</Link></Button>} />
    <form className="mb-4 flex flex-wrap items-end gap-2">
      <label className="field min-w-48 flex-1 sm:flex-none">{t("Search customers")}<input className="control" name="q" defaultValue={filter} maxLength={120} /></label>
      <label className="field">{t("Search by")}<select className="control" name="by" defaultValue={column}>
        <option value="full_name">{t("Name")}</option><option value="email">{t("Email")}</option><option value="phone">{t("Phone")}</option>
      </select></label>
      <label className="field">{t("Status")}<select className="control" name="status" defaultValue={status}>
        <option value="active">{t("Active")}</option><option value="archived">{t("Archived")}</option><option value="all">{t("All customers")}</option>
      </select></label>
      <Button variant="outline" className="h-10">{t("Apply")}</Button>
    </form>
    <div className="panel overflow-x-auto">
      <table className="data-table">
        <thead><tr><th>{t("Name")}</th><th>{t("Email")}</th><th>{t("Phone")}</th><th>{t("Vehicles")}</th><th>{t("Status")}</th></tr></thead>
        <tbody>
          {data.slice(0, pageSize).map((customer) => <tr key={customer.id}>
            <td><Link className="font-medium hover:text-primary hover:underline" href={`/${slug}/customers/${customer.id}`}>{customer.full_name}</Link></td>
            <td>{customer.email ?? "—"}</td><td>{customer.phone ?? "—"}</td>
            <td>{customer.vehicles[0]?.count ?? 0}</td><td>{customer.archived_at ? t("Archived") : t("Active")}</td>
          </tr>)}
          {!data.length && <tr><td colSpan={5}><Empty>{t("No customers match this view.")}</Empty></td></tr>}
        </tbody>
      </table>
    </div>
    <Paging page={page} hasNext={data.length > pageSize} query={new URLSearchParams({ q: filter, status, by: column })} />
  </>
}
