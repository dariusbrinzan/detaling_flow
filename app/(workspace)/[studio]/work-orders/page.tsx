import { getTranslation } from "@/lib/translate-server"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Empty, Heading, Paging, pageSize, readPage } from "@/components/records"
import { appointmentStatuses } from "@/lib/calendar"
import { money, statusLabel } from "@/lib/format"
import { requireStudio } from "@/lib/workspace"
import type { QuoteRecipient } from "@/lib/documents/quote"

export default async function WorkOrders({ params, searchParams }: {
  params: Promise<{ studio: string }>
  searchParams: Promise<{ status?: string; mine?: string; page?: string }>
}) {
  const t = await getTranslation()
  const { studio: slug } = await params
  const { studio, db, userId } = await requireStudio(slug)
  const { status, mine, page: pageParam } = await searchParams
  const filter = appointmentStatuses.find((value) => value === status)
  const page = readPage(pageParam)
  const start = (page - 1) * pageSize

  let query = db.from("work_orders").select("id, number, status, paid_minor, total_minor, quotes(currency, recipient)")
    .eq("studio_id", studio.id).order("number", { ascending: false }).range(start, start + pageSize)
  if (filter) query = query.eq("status", filter)
  if (mine === "yes") query = query.eq("employee_id", userId)
  const { data, error } = await query
  if (error) throw new Error("Unable to load work orders", { cause: error })

  return <>
    <Heading title={t("Work orders")} description={t("Track approved jobs, staff assignments and balances.")}
      action={<Button asChild variant="outline"><Link href={`/${slug}/quotes?status=accepted`}>{t("Accepted quotes")}</Link></Button>} />
    <form className="mb-4 flex flex-wrap items-end gap-2">
      <label className="field">{t("Status")}<select name="status" className="control" defaultValue={filter ?? "all"}>
        <option value="all">{t("All statuses")}</option>
        {appointmentStatuses.map((value) => <option key={value} value={value}>{t(statusLabel(value))}</option>)}
      </select></label>
      <label className="field">{t("Assignments")}<select name="mine" className="control" defaultValue={mine === "yes" ? "yes" : "all"}>
        <option value="all">{t("Everyone")}</option><option value="yes">{t("Assigned to me")}</option>
      </select></label>
      <Button variant="outline" className="h-10">{t("Apply")}</Button>
    </form>
    <div className="panel overflow-x-auto"><table className="data-table">
      <thead><tr><th>{t("Work order")}</th><th>{t("Customer")}</th><th>{t("Vehicle")}</th><th>{t("Status")}</th><th>{t("Balance")}</th></tr></thead>
      <tbody>{data.slice(0, pageSize).map((order) => {
        const quote = order.quotes as unknown as { currency: string; recipient: QuoteRecipient } | null
        return <tr key={order.id}>
          <td><Link className="font-medium hover:text-primary hover:underline" href={`/${slug}/work-orders/${order.id}`}>WO-{order.number}</Link></td>
          <td>{quote?.recipient.customer ?? "—"}</td><td>{[quote?.recipient.make, quote?.recipient.model].filter(Boolean).join(" ") || "—"}</td>
          <td>{t(statusLabel(order.status))}</td><td>{money(order.total_minor - order.paid_minor, quote?.currency ?? studio.currency, studio.locale)}</td>
        </tr>
      })}
      {!data.length && <tr><td colSpan={5}><Empty>{t("No work orders match this view.")}</Empty></td></tr>}
      </tbody>
    </table></div>
    <Paging page={page} hasNext={data.length > pageSize} query={new URLSearchParams({ status: filter ?? "all", mine: mine === "yes" ? "yes" : "all" })} />
  </>
}
