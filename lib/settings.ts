import { z } from "zod"

export const weekdays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const
export const notificationEvents = {
  appointment_confirmation: "Appointment confirmations",
  appointment_reminder: "Appointment reminders",
  quote_approval: "Quotation approval requests",
  vehicle_ready: "Ready for pickup",
  warranty_registered: "Warranty registration",
  ceramic_maintenance: "Ceramic coating maintenance",
  ppf_inspection: "PPF inspection reminders",
  warranty_expiration: "Warranty expiration",
  review_request: "Review requests",
}
export type NotificationEvent = keyof typeof notificationEvents
export type WeeklySchedule = Partial<Record<typeof weekdays[number], { open: string; close: string }>>

export function readSchedule(values: FormData) {
  const schedule: WeeklySchedule = {}
  for (const day of weekdays) {
    const open = values.get(`${day}-open`)
    const close = values.get(`${day}-close`)
    if (open === "" && close === "") continue
    const clock = z.iso.time({ precision: -1 })
    if (!clock.safeParse(open).success || !clock.safeParse(close).success || String(open) >= String(close)) return null
    schedule[day] = { open: String(open), close: String(close) }
  }
  return schedule
}

export const currencies = ["EUR", "RON", "GBP", "USD", "CHF", "CAD", "AUD", "SEK", "NOK", "DKK", "PLN", "CZK", "HUF", "BGN", "NZD", "AED", "JPY", "SGD"] as const
