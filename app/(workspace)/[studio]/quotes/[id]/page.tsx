import { getTranslation } from "@/lib/translate-server"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Download, ExternalLink } from "lucide-react"
import { Empty, Heading, Section } from "@/components/records"
import { RecordForm } from "@/components/record-form"
import { Button } from "@/components/ui/button"
import { QuoteSummary } from "@/components/quote-summary"
import { getQuote } from "@/lib/documents/quote-data"
import { dateTime, money, statusLabel } from "@/lib/format"
import { requireStudio } from "@/lib/workspace"
import { convertQuote, publishQuote, saveQuote } from "../actions"
import { QuoteForm } from "../quote-form"

async function QuoteEditor({ slug, id }: { slug: string; id: string | null }) {
  const t = await getTranslation()
  const { db, role, studio } = await requireStudio(slug)
  if (role === "detailer") notFound()
  const quote = id ? await getQuote(slug, id) : null
  const [customers, vehicles, services, studioConfig] = await Promise.all([
    db.from("customers").select("id, full_name, archived_at").eq("studio_id", studio.id).order("full_name"),
    db.from("vehicles").select("id, customer_id, make, model, plate").eq("studio_id", studio.id).order("make").order("model"),
    db.from("services").select("id, name, price_minor, tax_bps, archived_at").eq("studio_id", studio.id).order("name"),
    db.from("studios").select("quote_terms").eq("id", studio.id).single(),
  ])
  const error = customers.error || vehicles.error || services.error || studioConfig.error
  if (error) throw new Error("Unable to load quotation form", { cause: error })
  const eligible = (customers.data ?? []).filter((entry) => !entry.archived_at || entry.id === quote?.record.customer_id)
  if (!eligible.length || !vehicles.data?.length) return <Link className="text-sm text-primary hover:underline" href={`/${slug}/vehicles/new`}>{t("Register a vehicle for an active customer first")}</Link>
  const catalog = (services.data ?? []).filter((service) => !service.archived_at || quote?.document.items.some((item) => item.service_id === service.id))

  return <QuoteForm action={saveQuote.bind(null, slug, id)} customers={eligible} vehicles={vehicles.data}
    services={catalog} vat={studio.vat_bps} currency={quote?.document.currency ?? studio.currency}
    terms={studioConfig.data?.quote_terms ?? ""} record={quote ? { ...quote.record, items: quote.document.items } : undefined} />
}

export default async function Quotation({ params }: { params: Promise<{ studio: string; id: string }> }) {
  const t = await getTranslation()
  const { studio: slug, id } = await params
  const base = `/${slug}/quotes`
  const back = { href: base, label: "Quotes" }
  if (id === "new") return <><Heading title={t("New quotation")} back={back} />
    <div className="panel max-w-3xl p-5"><QuoteEditor slug={slug} id={null} /></div></>

  const { document, record, studio, role, db } = await getQuote(slug, id)
  const [history, order] = await Promise.all([
    db.from("quote_versions").select("id, event, created_at, snapshot").eq("studio_id", studio.id).eq("quote_id", id).order("id", { ascending: false }),
    db.from("work_orders").select("id, number, paid_minor, total_minor").eq("studio_id", studio.id).eq("quote_id", id).maybeSingle(),
  ])
  if (history.error || order.error) throw new Error("Unable to load quotation history", { cause: history.error || order.error })
  const expired = Date.parse(document.expires_at) <= Date.now()
  const canEdit = role !== "detailer"
  const approvalUrl = process.env.APP_URL
    ? new URL(`/approve/${record.public_token}`, process.env.APP_URL).toString() : `/approve/${record.public_token}`
  const state = document.status === "sent" && expired ? "expired" : document.status
  return <>
    <Heading title={t("Quotation Q-{0}", document.number)} description={t(statusLabel(state))} back={back}
      action={<Button asChild variant="outline"><a href={`${base}/${id}/pdf`}><Download />{t("Download PDF")}</a></Button>} />
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(260px,1fr)]">
      <div className="space-y-4">
        <Section title={t("Quotation summary")}><QuoteSummary doc={document} /></Section>
        {document.status === "draft" && canEdit && <Section title={t("Edit draft")}><QuoteEditor slug={slug} id={id} /></Section>}
      </div>
      <div className="space-y-4">
        <Section title={t("Customer approval")}>
          <div className="space-y-3 text-sm">
            {document.status === "draft" && canEdit && <RecordForm compact action={publishQuote.bind(null, slug, id)} label={t("Create approval link")} />}
            {state === "sent" || (state === "accepted" && !expired) ? <>
              <label className="field">{t("Approval link")}<input className="control" value={approvalUrl} readOnly /></label>
              <a className="inline-flex items-center gap-2 text-primary hover:underline" href={approvalUrl} target="_blank" rel="noreferrer">{t("Open customer view")}{" "}<ExternalLink className="size-3.5" /></a>
              <p className="text-muted-foreground">{t("Link expires")}{" "}{dateTime(document.expires_at, studio.timezone, studio.locale)}.</p>
            </> : <p className="text-muted-foreground">{t(statusLabel(state))}</p>}
            {document.accepted_at && <p>{t("Accepted")}{" "}{dateTime(document.accepted_at, studio.timezone, studio.locale)}.</p>}
            {order.data ? <>
              <Link className="text-primary hover:underline" href={`/${slug}/work-orders/${order.data.id}`}>{t("Open work order WO-")}{order.data.number}</Link>
              <p>{t("Paid")}{" "}{money(order.data.paid_minor, document.currency)}{" "}{t("· Due")}{" "}{money(order.data.total_minor - order.data.paid_minor, document.currency)}</p>
            </> : canEdit && state === "accepted" && <RecordForm action={convertQuote.bind(null, slug, id)} label={t("Convert to work order")} />}
          </div>
        </Section>
        <Section title={t("Quotation history")}>
          {history.data?.length ? <ul className="space-y-3 text-sm">{history.data.map((event) => <li key={event.id}>
            <details><summary className="cursor-pointer font-medium">{t(event.event)}</summary>
              <ul className="mt-1 text-muted-foreground">{event.snapshot.items?.map((item: { description: string; quantity: number }, index: number) => <li key={index}>{item.quantity} × {item.description}</li>)}</ul>
              <p className="text-muted-foreground">{t("Total")}{" "}{money(event.snapshot.totals.total, document.currency)}</p>
            </details>
            <time className="text-xs text-muted-foreground" dateTime={event.created_at}>{dateTime(event.created_at, studio.timezone, studio.locale)}</time>
          </li>)}</ul> : <Empty>{t("No quotation events recorded.")}</Empty>}
        </Section>
      </div>
    </div>
  </>
}
