import { getTranslation } from "@/lib/translate-server"
import Link from "next/link"
import { ArrowDownRight, ArrowUpRight, BadgeCheck, Calendar, CheckCircle2, CircleDollarSign, Clock3, Plus, ReceiptText, UsersRound } from "lucide-react"
import { z } from "zod"
import { Button } from "@/components/ui/button"
import { Empty, Heading, Section } from "@/components/records"
import { RevenueChart } from "@/components/revenue-chart"
import { localDateTime } from "@/lib/calendar"
import { dateTime, money, statusLabel } from "@/lib/format"
import { getUiLanguage } from "@/lib/ui-language-server"
import { dictionary } from "@/lib/i18n"
import { requireStudio } from "@/lib/workspace"

type Dashboard = {
  revenue: number; completed: number; active_customers: number; upcoming: number; average: number
  outstanding: number; expiring: number; granularity: string; currencies: string[]
  trend: { date: string; value: number }[]
  popular: { label: string; jobs: number }[]
  appointments: { id: string; starts_at: string; ends_at: string; status: string; full_name: string; vehicle: string; employee: string | null }[]
  activity: { kind: "quote" | "work-order" | "warranty"; id: string; at: string; title: string }[]
  warranties: { id: string; number: number; expires_on: string; product: string; customer: string | null }[]
}

const rangeSchema = z.object({ from: z.iso.date(), to: z.iso.date() })
  .refine(({ from, to }) => from <= to && Date.parse(to) - Date.parse(from) <= 366 * 86400000)

export default async function Overview({ params, searchParams }: {
  params: Promise<{ studio: string }>
  searchParams: Promise<{ from?: string; to?: string; currency?: string }>
}) {
  const t = await getTranslation()
  const { studio, role, db } = await requireStudio((await params).studio)
  const copy = dictionary(await getUiLanguage())
  const base = `/${studio.slug}`
  const search = await searchParams
  const days = rangeSchema.safeParse(search)
  const today = localDateTime(new Date(), studio.timezone).slice(0, 10)
  const [year, month] = today.split("-").map(Number)
  const from = days.success ? days.data.from : `${today.slice(0, 7)}-01`
  const to = days.success ? days.data.to : new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10)
  const currency = typeof search.currency === "string" && /^[A-Z]{3}$/.test(search.currency) ? search.currency : studio.currency

  const { data, error } = await db.rpc("studio_dashboard", {
    target_studio: studio.id, first_day: from, last_day: to, report_currency: currency,
  })
  if (error || !data) throw new Error("Unable to load studio dashboard", { cause: error })
  const report: Dashboard = data
  const displayMoney = (value: number) => money(value, currency, studio.locale)
  const stats = [
    { label: copy.revenue, value: displayMoney(report.revenue), icon: CircleDollarSign, href: "/work-orders" },
    { label: copy.completed, value: report.completed, icon: CheckCircle2, href: "/work-orders?status=completed" },
    { label: copy.upcoming, value: report.upcoming, icon: Calendar, href: "/calendar" },
    { label: copy.activeCustomers, value: report.active_customers, icon: UsersRound, href: "/customers" },
    { label: copy.average, value: displayMoney(report.average), icon: ReceiptText, href: "/work-orders?status=completed" },
    { label: copy.outstanding, value: displayMoney(report.outstanding), icon: Clock3, href: "/work-orders" },
    { label: copy.expiring, value: report.expiring, icon: BadgeCheck, href: "/warranties?state=active" },
  ]
  const sections = { quote: "quotes", "work-order": "work-orders", warranty: "warranties" }
  const time = new Intl.DateTimeFormat(studio.locale, { hour: "2-digit", minute: "2-digit", timeZone: studio.timezone })
  const activeCurrencies = [...new Set([studio.currency, currency, ...report.currencies])]

  return <>
    <Heading title={copy.overview} description={copy.overviewDescription}
      action={role !== "detailer" && <Button asChild><Link href={`${base}/calendar/new`}><Plus />{copy.newAppointment}</Link></Button>} />
    <form className="mb-5 flex flex-wrap items-end gap-2">
      <label className="field">{copy.from}<input className="control" type="date" name="from" defaultValue={from} required /></label>
      <label className="field">{copy.to}<input className="control" type="date" name="to" defaultValue={to} required /></label>
      {activeCurrencies.length > 1 && <label className="field">{copy.currency}<select name="currency" defaultValue={currency} className="control">
        {activeCurrencies.map((item) => <option key={item} value={item}>{item}</option>)}
      </select></label>}
      <Button className="h-10" variant="outline">{copy.apply}</Button>
      <Button className="h-10" asChild variant="ghost"><Link href={base}>{copy.month}</Link></Button>
    </form>
    {(search.from || search.to) && !days.success && <p className="error mb-4" role="alert">{t("Choose a valid date range of up to 367 days.")}</p>}
    <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
      {stats.map(({ label, value, icon: Icon, href }, index) => <Link className={`panel group space-y-3 p-3 hover:border-primary/45 sm:p-4 ${index === stats.length - 1 ? "col-span-2" : ""}`} key={label} href={base + href}>
        <div className="flex items-start gap-2 text-xs font-medium text-muted-foreground sm:text-sm">
          <Icon className="mt-0.5 size-4 shrink-0" aria-hidden /><span>{label}</span>
          <ArrowUpRight className="ml-auto hidden size-4 shrink-0 text-primary opacity-0 group-hover:opacity-100 sm:block" aria-hidden />
        </div>
        <div className="break-words text-xl font-semibold tracking-tight tabular-nums sm:text-2xl">{value}</div>
      </Link>)}
    </div>
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.8fr)_minmax(300px,1fr)]">
      <div className="contents xl:flex xl:flex-col xl:gap-4">
        <div className="order-1">
          <Section title={copy.revenueTrend}>
            <RevenueChart values={report.trend} locale={studio.locale} currency={currency} monthly={report.granularity === "month"} />
          </Section>
        </div>
        <div className="order-3">
          <Section title={copy.popular}>
            {report.popular.length ? <ul className="space-y-4">{report.popular.map((item) => <li className="space-y-1.5" key={item.label}>
              <div className="flex justify-between gap-2 text-sm"><span>{item.label}</span><span className="text-muted-foreground">{item.jobs}</span></div>
              <div className="h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary/75" style={{ width: `${100 * item.jobs / report.popular[0].jobs}%` }} /></div>
            </li>)}</ul> : <Empty>{t("No services on completed work orders in this range.")}</Empty>}
          </Section>
        </div>
        <div className="order-5">
          <Section title={copy.expiringWarranties}>
            {report.warranties.length ? <ul className="divide-y divide-border text-sm">{report.warranties.map((warranty) => <li key={warranty.id} className="py-2">
              <Link className="font-medium hover:text-primary hover:underline" href={`${base}/warranties/${warranty.id}`}>W-{warranty.number} · {warranty.product}</Link>
              <p className="text-xs text-muted-foreground">{warranty.customer}{" "}{t("· Expires")}{" "}{warranty.expires_on}</p>
            </li>)}</ul> : <Empty>{t("No warranties expire in the next 30 days.")}</Empty>}
          </Section>
        </div>
      </div>
      <div className="contents xl:flex xl:flex-col xl:gap-4">
        <div className="order-2">
          <Section title={copy.today}>
            {report.appointments.length ? <ul className="divide-y divide-border">{report.appointments.map((appointment) => <li key={appointment.id}>
              <Link className="flex items-start gap-3 py-3 text-sm hover:text-primary" href={`${base}/calendar/${appointment.id}`}>
                <span className="rounded-md bg-muted px-2 py-1 text-xs font-semibold">{time.format(new Date(appointment.starts_at))}</span>
                <span className="min-w-0 flex-1"><span className="block font-medium">{appointment.full_name}</span>
                  <span className="block text-xs text-muted-foreground">{appointment.vehicle}{appointment.employee && ` · ${appointment.employee}`}</span></span>
                <span className="text-right text-xs text-muted-foreground">{t(statusLabel(appointment.status))}</span>
              </Link>
            </li>)}</ul> : <Empty>{t("No appointments scheduled today.")}</Empty>}
          </Section>
        </div>
        <div className="order-4">
          <Section title={copy.activity}>
            {report.activity.length ? <ul className="divide-y divide-border">{report.activity.map((item) => <li key={item.id}>
              <Link href={`${base}/${sections[item.kind]}/${item.id}`} className="flex items-start gap-2 py-3 text-sm hover:text-primary">
                <ArrowDownRight className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden /><span>{item.title}
                  <time className="block text-xs text-muted-foreground" dateTime={item.at}>{dateTime(item.at, studio.timezone, studio.locale)}</time></span>
              </Link>
            </li>)}</ul> : <Empty>{t("No recent activity in this range.")}</Empty>}
          </Section>
        </div>
      </div>
    </div>
  </>
}
