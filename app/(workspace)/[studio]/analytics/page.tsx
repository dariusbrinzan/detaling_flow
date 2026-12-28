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
  const { studio: slug } = await params
  const { studio, db, role } = await requireStudio(slug)
  const access = await getEntitlements(slug)
  if (!access.business) return <><Heading title="Analytics" />
    <Section title="Advanced analytics"><p className="text-sm">Available on Business.</p>
      {(role === "owner" || role === "manager") && <Button asChild className="mt-4"><Link href={`/${slug}/billing`}>View plans</Link></Button>}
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
    <Heading title="Analytics" description="Compare location performance, staff throughput and quotation conversion." />
    <form className="mb-4 flex flex-wrap items-end gap-2">
      <label className="field">From<input className="control" type="date" name="from" defaultValue={from} required /></label>
      <label className="field">To<input className="control" type="date" name="to" defaultValue={to} required /></label>
      <Button className="h-10" variant="outline">Apply range</Button>
    </form>
    {(search.from || search.to) && !valid.success && <p className="error mb-4" role="alert">Choose a valid date range of up to 367 days.</p>}
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <Section title="Quotation conversion">
        <p className="text-3xl font-semibold">{percent.format(report.quotes.published ? report.quotes.accepted / report.quotes.published : 0)}</p>
        <p className="mt-2 text-sm text-muted-foreground">{report.quotes.accepted} accepted · {report.quotes.published} published · {report.quotes.drafts} drafts</p>
      </Section>
      <Section title="Employee throughput">
        {report.employees.length ? <ul className="divide-y divide-border">{report.employees.map((row) => <li className="flex flex-wrap justify-between gap-2 py-2 text-sm" key={row.employee}>
          <span>{row.employee}</span><span className="text-muted-foreground">{row.completed} completed / {row.jobs} orders</span>
        </li>)}</ul> : <Empty>No work orders in this range.</Empty>}
      </Section>
      <Section title="Work orders by location">
        {report.locations.length ? <div className="overflow-x-auto"><table className="data-table">
          <thead><tr><th>Location</th><th>Jobs</th><th>Paid</th><th>Outstanding</th></tr></thead>
          <tbody>{report.locations.map((row) => <tr key={`${row.location}-${row.currency}`}>
            <td>{row.location}</td><td>{row.jobs}</td><td>{money(row.paid, row.currency, studio.locale)}</td><td>{money(row.outstanding, row.currency, studio.locale)}</td>
          </tr>)}</tbody>
        </table></div> : <Empty>No work orders in this range.</Empty>}
      </Section>
      <Section title="Scheduled hours by location">
        {report.schedule.length ? <div className="overflow-x-auto"><table className="data-table">
          <thead><tr><th>Location</th><th>Appointments</th><th>Cancelled</th><th>Hours</th></tr></thead>
          <tbody>{report.schedule.map((row) => <tr key={row.location}>
            <td>{row.location}</td><td>{row.booked}</td><td>{row.cancelled}</td><td>{new Intl.NumberFormat(studio.locale, { maximumFractionDigits: 1 }).format(row.booked_hours)}</td>
          </tr>)}</tbody>
        </table></div> : <Empty>No appointments in this range.</Empty>}
      </Section>
    </div>
  </>
}
