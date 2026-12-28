import { getTranslation } from "@/lib/translate-server"
import Link from "next/link"
import { addDays, formatISO } from "date-fns"
import { z } from "zod"
import { Button } from "@/components/ui/button"
import { Empty, Heading, Section } from "@/components/records"
import { getEntitlements } from "@/lib/billing/server"
import { dayBoundary, localDateTime } from "@/lib/calendar"
import { money } from "@/lib/format"
import { requireStudio } from "@/lib/workspace"

type Analytics = {
  locations: { location: string; currency: string; jobs: number; completed: number; quoted: number; paid: number; outstanding: number }[]
  employees: { employee: string; jobs: number; completed: number }[]
  quotes: { total: number; accepted: number; published: number; drafts: number }
  schedule: { location: string; booked: number; cancelled: number; booked_hours: number }[]
}

const range = z.object({ from: z.iso.date(), to: z.iso.date() })
  .refine(({ from, to }) => to >= from && Date.parse(to) - Date.parse(from) <= 366 * 86400000)

export default async function AnalyticsPage({ params, searchParams }: {
  params: Promise<{ studio: string }>
  searchParams: Promise<{ from?: string; to?: string }>
}) {
  const t = await getTranslation()
  const { studio: slug } = await params
  const { studio, db, role } = await requireStudio(slug)
  const access = await getEntitlements(slug)
  if (!access.business) return <><Heading title={t("Analytics")} />
    <Section title={t("Advanced analytics")}><p className="text-sm">{t("Available on Business.")}</p>
      {(role === "owner" || role === "manager") && <Button asChild className="mt-4"><Link href={`/${slug}/billing`}>{t("View plans")}</Link></Button>}
    </Section></>
  const search = await searchParams
  const valid = range.safeParse(search)
  const today = localDateTime(new Date(), studio.timezone).slice(0, 10)
  const from = valid.success ? valid.data.from : `${today.slice(0, 7)}-01`
  const to = valid.success ? valid.data.to : today
  const after = addDays(new Date(`${to}T12:00:00`), 1)
  const { data, error } = await db.rpc("advanced_analytics", {
    target_studio: studio.id, date_from: dayBoundary(from, studio.timezone).toISOString(),
    date_to: dayBoundary(formatISO(after, { representation: "date" }), studio.timezone).toISOString(),
  })
  if (error) throw new Error("Unable to load advanced analytics", { cause: error })
  const report: Analytics = data
  const percent = new Intl.NumberFormat(studio.locale, { style: "percent", maximumFractionDigits: 1 })

  return <>
    <Heading title={t("Analytics")} description={t("Compare location performance, staff throughput and quotation conversion.")} />
    <form className="mb-4 flex flex-wrap items-end gap-2">
      <label className="field">{t("From")}<input className="control" type="date" name="from" defaultValue={from} required /></label>
      <label className="field">{t("To")}<input className="control" type="date" name="to" defaultValue={to} required /></label>
      <Button className="h-10" variant="outline">{t("Apply range")}</Button>
    </form>
    {(search.from || search.to) && !valid.success && <p className="error mb-4" role="alert">{t("Choose a valid date range of up to 367 days.")}</p>}
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <Section title={t("Quotation conversion")}>
        <p className="text-3xl font-semibold">{percent.format(report.quotes.published ? report.quotes.accepted / report.quotes.published : 0)}</p>
        <p className="mt-2 text-sm text-muted-foreground">{report.quotes.accepted}{" "}{t("accepted ·")}{" "}{report.quotes.published}{" "}{t("published ·")}{" "}{report.quotes.drafts}{" "}{t("drafts")}</p>
      </Section>
      <Section title={t("Employee throughput")}>
        {report.employees.length ? <ul className="divide-y divide-border">{report.employees.map((row) => <li className="flex flex-wrap justify-between gap-2 py-2 text-sm" key={row.employee}>
          <span>{row.employee}</span><span className="text-muted-foreground">{row.completed}{" "}{t("completed /")}{" "}{row.jobs}{" "}{t("orders")}</span>
        </li>)}</ul> : <Empty>{t("No work orders in this range.")}</Empty>}
      </Section>
      <Section title={t("Work orders by location")}>
        {report.locations.length ? <div className="overflow-x-auto"><table className="data-table">
          <thead><tr><th>{t("Location")}</th><th>{t("Jobs")}</th><th>{t("Paid")}</th><th>{t("Outstanding")}</th></tr></thead>
          <tbody>{report.locations.map((row) => <tr key={`${row.location}-${row.currency}`}>
            <td>{row.location}</td><td>{row.jobs}</td><td>{money(row.paid, row.currency, studio.locale)}</td><td>{money(row.outstanding, row.currency, studio.locale)}</td>
          </tr>)}</tbody>
        </table></div> : <Empty>{t("No work orders in this range.")}</Empty>}
      </Section>
      <Section title={t("Scheduled hours by location")}>
        {report.schedule.length ? <div className="overflow-x-auto"><table className="data-table">
          <thead><tr><th>{t("Location")}</th><th>{t("Appointments")}</th><th>{t("Cancelled")}</th><th>{t("Hours")}</th></tr></thead>
          <tbody>{report.schedule.map((row) => <tr key={row.location}>
            <td>{row.location}</td><td>{row.booked}</td><td>{row.cancelled}</td><td>{new Intl.NumberFormat(studio.locale, { maximumFractionDigits: 1 }).format(row.booked_hours)}</td>
          </tr>)}</tbody>
        </table></div> : <Empty>{t("No appointments in this range.")}</Empty>}
      </Section>
    </div>
  </>
}
