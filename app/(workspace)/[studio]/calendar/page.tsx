import { getUiLanguage } from "@/lib/ui-language-server"
import { getTranslation } from "@/lib/translate-server"
import Link from "next/link"
import { ChevronLeft, ChevronRight, Plus } from "lucide-react"
import { z } from "zod"
import { Button } from "@/components/ui/button"
import { Heading } from "@/components/records"
import { calendarRange, dayBoundary, localDateTime, type CalendarView } from "@/lib/calendar"
import { identifier } from "@/lib/forms"
import { requireStudio } from "@/lib/workspace"
import { CalendarGrid, type CalendarEntry } from "./calendar-grid"

export default async function Calendar({ params, searchParams }: {
  params: Promise<{ studio: string }>
  searchParams: Promise<{ date?: string; view?: string; location?: string }>
}) {
  const t = await getTranslation()
  const { studio: slug } = await params
  const { studio, db, role } = await requireStudio(slug)
  const search = await searchParams
  const today = localDateTime(new Date(), studio.timezone).slice(0, 10)
  const parsedDate = z.iso.date().safeParse(search.date)
  const date = parsedDate.success && parsedDate.data >= "1900-01-01" && parsedDate.data <= "2200-12-31" ? parsedDate.data : today
  const view: CalendarView = search.view === "day" || search.view === "month" ? search.view : "week"
  const range = calendarRange(date, view)
  const displayLanguage = await getUiLanguage()
  const dateFormat = new Intl.DateTimeFormat(displayLanguage, { month: "short", day: "numeric", weekday: "short", timeZone: "UTC" })
  const titleFormat = new Intl.DateTimeFormat(displayLanguage, { month: "long", year: "numeric", timeZone: "UTC" })
  const location = identifier.safeParse(search.location)
  const calendarUrl = (day: string, mode = view) => `/${slug}/calendar?view=${mode}&date=${day}${location.success ? `&location=${location.data}` : ""}`
  let query = db.from("appointments").select("id, starts_at, status, vehicles(make, model, customers(full_name))")
    .eq("studio_id", studio.id).gte("starts_at", dayBoundary(range.days[0], studio.timezone).toISOString())
    .lt("starts_at", dayBoundary(range.end, studio.timezone).toISOString()).order("starts_at")
  if (location.success) query = query.eq("location_id", location.data)
  const [results, locations] = await Promise.all([query, db.from("locations").select("id, name").eq("studio_id", studio.id).order("name")])
  if (results.error || locations.error) throw new Error("Unable to load appointments", { cause: results.error || locations.error })
  const data = results.data ?? []

  const byDay = new Map<string, CalendarEntry[]>()
  for (const appointment of data) {
    const local = localDateTime(new Date(appointment.starts_at), studio.timezone)
    const vehicle = appointment.vehicles as unknown as { make: string; model: string; customers: { full_name: string } | null } | null
    const key = local.slice(0, 10)
    const entries = byDay.get(key) ?? []
    entries.push({
      id: appointment.id, startsAt: appointment.starts_at, time: local.slice(11),
      name: vehicle?.customers?.full_name ?? t("Customer"), vehicle: vehicle ? `${vehicle.make} ${vehicle.model}` : "",
      status: appointment.status,
    })
    byDay.set(key, entries)
  }

  return <>
    <Heading title="Calendar" description={studio.timezone}
      action={role !== "detailer" && <div className="flex flex-wrap gap-2"><Button asChild variant="outline"><Link href={`/${slug}/booking-requests`}>{t("Booking requests")}</Link></Button><Button asChild><Link href={`/${slug}/calendar/new?date=${date}`}><Plus />{t("New appointment")}</Link></Button></div>} />
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button asChild variant="outline" size="icon"><Link aria-label={t("Previous period")} href={calendarUrl(range.previous)}><ChevronLeft /></Link></Button>
        <Button asChild variant="outline" size="icon"><Link aria-label={t("Next period")} href={calendarUrl(range.next)}><ChevronRight /></Link></Button>
        <Button asChild variant="outline"><Link href={calendarUrl(today)}>{t("Today")}</Link></Button>
        <span className="ml-1 text-sm font-semibold">{titleFormat.format(new Date(date))}</span>
      </div>
      <nav className="flex items-center gap-1" aria-label={t("Calendar views")}>
        {(["day", "week", "month"] as const).map((mode) => <Button key={mode} asChild variant={view === mode ? "default" : "outline"}>
          <Link className="capitalize" aria-current={view === mode ? "page" : undefined} href={calendarUrl(date, mode)}>{t(mode === "day" ? "Day" : mode === "week" ? "Week" : "Month")}</Link>
        </Button>)}
      </nav>
    </div>
    {!!locations.data?.length && <form className="mb-4 flex items-end gap-2">
      <input type="hidden" name="date" value={date} /><input type="hidden" name="view" value={view} />
      <label className="field">{t("Location")}<select className="control" name="location" defaultValue={location.success ? location.data : ""}>
        <option value="">{t("All locations")}</option>{locations.data.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
      </select></label>
      <Button variant="outline" className="h-10">{t("Apply")}</Button>
    </form>}
    <CalendarGrid slug={slug} selected={date} view={view} today={today} canEdit={role !== "detailer"}
      days={range.days.map((day) => ({ date: day, label: dateFormat.format(new Date(day)), entries: byDay.get(day) ?? [] }))} />
  </>
}
