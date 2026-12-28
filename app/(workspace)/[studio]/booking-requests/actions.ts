"use server"

import { redirect } from "next/navigation"
import { revalidatePath } from "next/cache"
import { z } from "zod"
import { wallTime } from "@/lib/calendar"
import { fields, formError, identifier, optionalId, type FormState } from "@/lib/forms"
import { requireStudio } from "@/lib/workspace"

export async function reviewBooking(slug: string, id: string, confirm: boolean, _: FormState, form: FormData): Promise<FormState> {
  const { db, studio, role } = await requireStudio(slug)
  if (role === "detailer" || !identifier.safeParse(id).success) return { error: "You cannot review this request." }

  let start: string | null = null
  let employee: string | null = null
  if (confirm) {
    const parsed = z.object({ date: z.iso.date(), time: z.iso.time({ precision: -1 }), employee: optionalId }).safeParse(fields(form))
    if (!parsed.success) return formError(parsed.error)
    const instant = wallTime(parsed.data.date, parsed.data.time, studio.timezone)
    if (!instant || +instant <= Date.now()) return { error: "Choose an available future start time." }
    start = instant.toISOString()
    employee = parsed.data.employee
  }

  const { data, error } = await db.rpc("review_booking", {
    target_studio: studio.id, target_request: id, decision: confirm ? "confirm" : "decline", schedule_at: start, assigned_employee: employee,
  })
  if (error?.code === "23P01") return { error: "The vehicle or employee is already booked at that time." }
  if (error || !data) return { error: "Unable to update this booking request." }
  revalidatePath(`/${slug}/booking-requests`)
  if (confirm) redirect(`/${slug}/calendar/${data}`)
  return { notice: "Request declined." }
}
