"use server"

import { z } from "zod"
import { wallTime } from "@/lib/calendar"
import { publicClient } from "@/lib/documents/quote-data"
import { fields, formError, identifier, notes, optionalText, text, type FormState } from "@/lib/forms"
import { allowRequest } from "@/lib/security/rate-limit"
import { adminClient } from "@/lib/supabase/admin"

const bookingInput = z.object({
  full_name: text(160), email: z.email().max(254), phone: text(40),
  make: text(90), model: text(90), plate: optionalText(30),
  date: z.iso.date(), time: z.iso.time({ precision: -1 }), service_id: identifier, notes,
})

export async function submitBooking(slug: string, _: FormState, form: FormData): Promise<FormState> {
  if (!/^[a-z0-9][a-z0-9-]{2,62}$/.test(slug)) return { error: "This booking page is unavailable." }
  if (form.get("website")) return { notice: "Your booking request was submitted." }
  if (!(await allowRequest("booking-submit", 10, 3600))) return { error: "Requests are temporarily limited. Try again later." }
  const parsed = bookingInput.safeParse(fields(form))
  if (!parsed.success) return formError(parsed.error)

  const { data: page } = await publicClient().rpc("get_public_booking", { studio_slug: slug })
  if (!page) return { error: "This booking page is unavailable." }
  const { date, time, ...payload } = parsed.data
  const instant = wallTime(date, time, page.timezone)
  if (!instant) return { error: "Choose an available local date and time." }
  const { data, error } = await adminClient().rpc("request_booking", {
    studio_slug: slug, payload: { ...payload, requested_at: instant.toISOString() },
  })
  if (error || !data) return { error: "Choose an available service and a future date during opening hours." }
  return { notice: "Your request was submitted. The studio will confirm availability." }
}
