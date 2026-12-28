import { tz, TZDate } from "@date-fns/tz"
import { addDays, addMonths, addWeeks, endOfMonth, format, startOfMonth, startOfWeek } from "date-fns"

export const appointmentStatuses = [
  "pending", "confirmed", "in_progress", "quality_inspection", "ready_for_pickup", "completed", "cancelled",
] as const

export type AppointmentStatus = typeof appointmentStatuses[number]
export type CalendarView = "day" | "week" | "month"

export function wallTime(date: string, time: string, timezone: string) {
  const [year, month, day] = date.split("-").map(Number)
  const [hours, minutes] = time.split(":").map(Number)
  const instant = new TZDate(year, month - 1, day, hours, minutes, timezone)
  if (!Number.isFinite(+instant) || format(instant, "yyyy-MM-dd HH:mm") !== `${date} ${time}`) return null
  return new Date(+instant)
}

export function localDateTime(date: Date, timezone: string) {
  return format(date, "yyyy-MM-dd'T'HH:mm", { in: tz(timezone) })
}

export function calendarRange(date: string, view: CalendarView) {
  const [year, month, day] = date.split("-").map(Number)
  const selected = TZDate.tz("UTC", year, month - 1, day, 12)
  const monday = { weekStartsOn: 1 as const }
  const first = view === "month" ? startOfWeek(startOfMonth(selected), monday)
    : view === "week" ? startOfWeek(selected, monday) : selected
  const count = view === "month" ? 7 + Math.round((+startOfWeek(endOfMonth(selected), monday) - +first) / 86_400_000)
    : view === "week" ? 7 : 1
  const step = view === "month" ? addMonths : view === "week" ? addWeeks : addDays
  const dateKey = (instant: Date) => format(instant, "yyyy-MM-dd", { in: tz("UTC") })
  return {
    days: Array.from({ length: count }, (_, index) => dateKey(addDays(first, index))),
    end: dateKey(addDays(first, count)),
    previous: dateKey(step(selected, -1)),
    next: dateKey(step(selected, 1)),
  }
}

export function dayBoundary(date: string, timezone: string) {
  const [year, month, day] = date.split("-").map(Number)
  return new Date(+new TZDate(year, month - 1, day, timezone))
}
