import { getTranslation } from "@/lib/translate-server"
import Link from "next/link"
import { Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Empty, Heading, Paging, pageSize, readPage } from "@/components/records"
import { localDateTime } from "@/lib/calendar"
import { warrantyStatus, warrantyTypes, type Warranty } from "@/lib/documents/warranty"
import { statusLabel } from "@/lib/format"
import { requireStudio } from "@/lib/workspace"

export default async function Warranties({ params, searchParams }: {
  params: Promise<{ studio: string }>
  searchParams: Promise<{ state?: string; page?: string }>
}) {
  const t = await getTranslation()
  const { studio: slug } = await params
  const { studio, db, role } = await requireStudio(slug)
  const { state, page: pageParam } = await searchParams
  const allowed = ["active", "expired", "scheduled", "revoked"]
  const filter = state && allowed.includes(state) ? state : "all"
  const today = localDateTime(new Date(), studio.timezone).slice(0, 10)
  const page = readPage(pageParam)
  const start = (page - 1) * pageSize

  let query = db.from("warranties").select("id, number, recipient, type, product, installed_on, expires_on, revoked_at")
    .eq("studio_id", studio.id).order("expires_on").order("number").range(start, start + pageSize)
  if (filter === "revoked") query = query.not("revoked_at", "is", null)
  if (filter === "expired") query = query.is("revoked_at", null).lt("expires_on", today)
  if (filter === "scheduled") query = query.is("revoked_at", null).gt("installed_on", today)
  if (filter === "active") query = query.is("revoked_at", null).lte("installed_on", today).gte("expires_on", today)
  const { data, error } = await query
  if (error) throw new Error("Unable to load warranties", { cause: error })

  return <>
    <Heading title={t("Warranties")} description={t("Installation coverage, certificates and maintenance deadlines.")}
      action={role !== "detailer" && <Button asChild><Link href={`/${slug}/warranties/new`}><Plus />{t("Issue warranty")}</Link></Button>} />
    <form className="mb-4 flex items-end gap-2">
      <label className="field">{t("Status")}<select name="state" className="control" defaultValue={filter}>
        <option value="all">{t("All warranties")}</option>
        {allowed.map((value) => <option key={value} value={value}>{t(statusLabel(value))}</option>)}
      </select></label>
      <Button variant="outline" className="h-10">{t("Apply")}</Button>
    </form>
    <div className="panel overflow-x-auto"><table className="data-table">
      <thead><tr><th>{t("Certificate")}</th><th>{t("Customer")}</th><th>{t("Coverage")}</th><th>{t("Expires")}</th><th>{t("Status")}</th></tr></thead>
      <tbody>{data.slice(0, pageSize).map((warranty) => {
        const recipient = warranty.recipient as Warranty["recipient"]
        return <tr key={warranty.id}>
          <td><Link className="font-medium hover:text-primary hover:underline" href={`/${slug}/warranties/${warranty.id}`}>W-{warranty.number}</Link></td>
          <td>{recipient.customer ?? "—"}</td>
          <td>{t(warrantyTypes[warranty.type as Warranty["type"]])}<p className="text-xs text-muted-foreground">{warranty.product}</p></td>
          <td>{warranty.expires_on}</td><td>{t(statusLabel(warrantyStatus(warranty, today)))}</td>
        </tr>
      })}
      {!data.length && <tr><td colSpan={5}><Empty>{t("No warranties match this view.")}</Empty></td></tr>}
      </tbody>
    </table></div>
    <Paging page={page} hasNext={data.length > pageSize} query={new URLSearchParams({ state: filter })} />
  </>
}
