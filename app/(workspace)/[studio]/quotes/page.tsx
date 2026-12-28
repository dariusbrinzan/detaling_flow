import { getTranslation } from "@/lib/translate-server"
import Link from "next/link"
import { Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Empty, Heading, Paging, pageSize, readPage } from "@/components/records"
import { dateTime, statusLabel } from "@/lib/format"
import { requireStudio } from "@/lib/workspace"
import type { QuoteRecipient } from "@/lib/documents/quote"

export default async function Quotes({ params, searchParams }: {
  params: Promise<{ studio: string }>
  searchParams: Promise<{ status?: string; page?: string }>
}) {
  const t = await getTranslation()
  const { studio: slug } = await params
  const { studio, db, role } = await requireStudio(slug)
  const { status, page: pageParam } = await searchParams
  const states = ["draft", "sent", "accepted", "declined", "expired"]
  const filter = status && states.includes(status) ? status : "all"
  const page = readPage(pageParam)
  const start = (page - 1) * pageSize

  let query = db.from("quotes").select("id, number, recipient, status, created_at, expires_at")
    .eq("studio_id", studio.id).order("number", { ascending: false }).range(start, start + pageSize)
  if (filter === "expired") query = query.or(`status.eq.expired,and(status.eq.sent,expires_at.lte.${new Date().toISOString()})`)
  else if (filter === "sent") query = query.eq("status", "sent").gt("expires_at", new Date().toISOString())
  else if (filter !== "all") query = query.eq("status", filter)
  const { data, error } = await query
  if (error) throw new Error("Unable to load quotations", { cause: error })

  return <>
    <Heading title={t("Quotes")} description={t("Draft, publish and track customer quotations.")}
      action={role !== "detailer" && <Button asChild><Link href={`/${slug}/quotes/new`}><Plus />{t("New quote")}</Link></Button>} />
    <form className="mb-4 flex items-end gap-2">
      <label className="field">{t("Status")}<select name="status" className="control" defaultValue={filter}>
        <option value="all">{t("All quotes")}</option>
        {states.map((value) => <option key={value} value={value}>{t(statusLabel(value))}</option>)}
      </select></label>
      <Button className="h-10" variant="outline">{t("Apply")}</Button>
    </form>
    <div className="panel overflow-x-auto"><table className="data-table">
      <thead><tr><th>{t("Quotation")}</th><th>{t("Customer")}</th><th>{t("Vehicle")}</th><th>{t("Created")}</th><th>{t("Status")}</th></tr></thead>
      <tbody>{data.slice(0, pageSize).map((quote) => {
        const recipient = quote.recipient as QuoteRecipient
        const state = quote.status === "sent" && Date.parse(quote.expires_at) <= Date.now() ? "expired" : quote.status
        return <tr key={quote.id}>
          <td><Link className="font-medium hover:text-primary hover:underline" href={`/${slug}/quotes/${quote.id}`}>Q-{quote.number}</Link></td>
          <td>{recipient.customer ?? "—"}</td><td>{[recipient.make, recipient.model].filter(Boolean).join(" ") || "—"}</td>
          <td>{dateTime(quote.created_at, studio.timezone, studio.locale)}</td><td>{t(statusLabel(state))}</td>
        </tr>
      })}
      {!data.length && <tr><td colSpan={5}><Empty>{t("No quotations match this view.")}</Empty></td></tr>}
      </tbody>
    </table></div>
    <Paging page={page} hasNext={data.length > pageSize} query={new URLSearchParams({ status: filter })} />
  </>
}
