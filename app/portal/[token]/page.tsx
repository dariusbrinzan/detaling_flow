import { getTranslation } from "@/lib/translate-server"
import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Empty, Section } from "@/components/records"
import { Button } from "@/components/ui/button"
import { dateTime, money, statusLabel } from "@/lib/format"
import { identifier } from "@/lib/forms"
import { allowRequest } from "@/lib/security/rate-limit"
import { adminClient } from "@/lib/supabase/admin"
import { warrantyTypes, type WarrantyType } from "@/lib/documents/warranty"

export const metadata: Metadata = { title: "Customer portal", referrer: "no-referrer", robots: "noindex, nofollow" }

type Portal = {
  customer: string; studio: string; locale: string; timezone: string; slug: string; booking: boolean
  appointments: { starts_at: string; ends_at: string; status: string; vehicle: string; services: string | null }[]
  quotes: { number: number; total: number; currency: string; public_token: string }[]
  work_orders: { number: number; status: string; total_minor: number; paid_minor: number; completed_at: string | null; currency: string; vehicle: string; services: string }[]
  warranties: { id: string; number: number; vehicle: string; type: WarrantyType; expires_on: string; maintenance_on: string | null; maintenance_requirements: string; revoked_at: string | null }[]
  photos: { id: string; file_name: string; stage: string; vehicle: string; created_at: string }[]
  vehicles: { vehicle: string; maintenance_on: string }[]
}

export default async function PortalPage({ params }: { params: Promise<{ token: string }> }) {
  const t = await getTranslation()
  const { token } = await params
  if (!identifier.safeParse(token).success || !(await allowRequest("portal-view", 180, 60))) notFound()
  const { data, error } = await adminClient().rpc("get_customer_portal", { link_token: token })
  if (error) throw new Error("Unable to load the customer portal", { cause: error })
  if (!data) notFound()
  const portal: Portal = data
  const dates = (date: string) => dateTime(date, portal.timezone, portal.locale)
  const base = `/portal/${token}`

  return <main className="mx-auto max-w-4xl px-4 py-8 sm:py-12">
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div><p className="text-sm font-semibold text-primary">{portal.studio}</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">{portal.customer}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t("Your vehicles, appointments and service records.")}</p>
      </div>
      {portal.booking && <Button asChild><Link href={`/book/${portal.slug}`}>{t("Request an appointment")}</Link></Button>}
    </div>
    <div className="grid items-start gap-4 sm:grid-cols-2">
      <Section title={t("Appointments")}>
        {portal.appointments.length ? <ul className="space-y-3 text-sm">{portal.appointments.map((entry, index) => <li key={index}>
          <div className="font-medium">{entry.vehicle} · {t(statusLabel(entry.status))}</div>
          <div>{dates(entry.starts_at)} – {dates(entry.ends_at)}</div>
          <div className="text-muted-foreground">{entry.services}</div>
        </li>)}</ul> : <Empty>{t("No upcoming appointments.")}</Empty>}
      </Section>
      <Section title={t("Quotations to review")}>
        {portal.quotes.length ? <ul className="space-y-3 text-sm">{portal.quotes.map((quote) => <li key={quote.number}>
          <Link className="font-medium text-primary hover:underline" href={`/approve/${quote.public_token}`}>{t("Review Q-")}{quote.number}</Link>
          <span className="ml-2">{money(quote.total, quote.currency, portal.locale)}</span>
        </li>)}</ul> : <Empty>{t("No quotations awaiting approval.")}</Empty>}
      </Section>
      <Section title={t("Service history and payments")}>
        {portal.work_orders.length ? <ul className="divide-y divide-border text-sm">{portal.work_orders.map((order) => <li className="space-y-1 py-2" key={order.number}>
          <p className="font-medium">WO-{order.number} · {order.vehicle} · {t(statusLabel(order.status))}</p>
          <p>{order.services}</p>
          {order.completed_at && <p className="text-muted-foreground">{dates(order.completed_at)}</p>}
          <p>{t("Paid")}{" "}{money(order.paid_minor, order.currency, portal.locale)}{" "}{t("· Due")}{" "}{money(order.total_minor - order.paid_minor, order.currency, portal.locale)}</p>
        </li>)}</ul> : <Empty>{t("No work orders available.")}</Empty>}
      </Section>
      <Section title={t("Certificates and maintenance")}>
        {portal.warranties.length ? <ul className="divide-y divide-border text-sm">{portal.warranties.map((entry) => <li className="space-y-1 py-2" key={entry.id}>
          <a className="font-medium text-primary hover:underline" href={`${base}/certificate/${entry.id}`}>{t("Download warranty W-")}{entry.number}</a>
          <p>{entry.vehicle} · {t(warrantyTypes[entry.type])} · {entry.revoked_at ? t("Revoked") : t("Expires {0}", entry.expires_on)}</p>
          {entry.maintenance_on && <p>{t("Recommended maintenance")}{" "}{entry.maintenance_on}</p>}
          {entry.maintenance_requirements && <p className="whitespace-pre-wrap text-muted-foreground">{entry.maintenance_requirements}</p>}
        </li>)}</ul> : <Empty>{t("No warranty certificates.")}</Empty>}
        {!!portal.vehicles.length && <ul className="mt-3 space-y-1 border-t border-border pt-3 text-sm">
          {portal.vehicles.map((entry, index) => <li key={index}>{entry.vehicle}{" "}{t("· Maintenance")}{" "}{entry.maintenance_on}</li>)}
        </ul>}
      </Section>
      <Section title={t("Before and after photos")}>
        {portal.photos.length ? <ul className="space-y-3 text-sm">{portal.photos.map((entry) => <li key={entry.id}>
          <a className="text-primary hover:underline" target="_blank" rel="noreferrer" href={`${base}/photo/${entry.id}`}>{entry.file_name}</a>
          <p className="text-muted-foreground">{entry.stage === "check-in" ? t("Before") : t("After")} · {entry.vehicle} · {dates(entry.created_at)}</p>
        </li>)}</ul> : <Empty>{t("No inspection photos have been shared.")}</Empty>}
      </Section>
    </div>
  </main>
}
