"use server"

import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { z } from "zod"
import { appointmentStatuses, localDateTime, wallTime } from "@/lib/calendar"
import { fields, formError, identifier, minorUnits, notes, optionalId, type FormState } from "@/lib/forms"
import { requireStudio } from "@/lib/workspace"

const appointmentInput = z.object({
  customer_id: identifier,
  vehicle_id: identifier,
  employee_id: optionalId,
  location_id: optionalId,
  date: z.iso.date(),
  time: z.iso.time({ precision: -1 }),
  duration: z.coerce.number().int().min(1).max(10080),
  status: z.enum(appointmentStatuses),
  price_minor: minorUnits,
  notes,
  services: z.array(identifier).min(1).max(30),
})

function scheduleError(code: string) {
  if (code === "P0003") return { error: "An active plan is required to schedule appointments." }
  if (code === "23P01") return { error: "The vehicle or assigned employee already has an appointment at that time." }
  if (code === "23503" || code === "22023") return { error: "Check the selected customer, vehicle, employee and services." }
  return { error: "Unable to update the appointment. Try again." }
}

export async function saveAppointment(slug: string, id: string | null, _: FormState, form: FormData): Promise<FormState> {
  const { db, studio, role } = await requireStudio(slug)
  if (role === "detailer" || (id && !identifier.safeParse(id).success)) return { error: "You cannot edit this appointment." }
  const parsed = appointmentInput.safeParse({ ...fields(form), services: form.getAll("services") })
  if (!parsed.success) return formError(parsed.error)

  const { date, time, duration, services, ...record } = parsed.data
  const startsAt = wallTime(date, time, studio.timezone)
  if (!startsAt) return { error: "The start time does not exist in the studio's time zone." }

  const { data, error } = await db.rpc("save_appointment", {
    target_studio: studio.id, target_appointment: id, service_ids: services,
    changes: { ...record, starts_at: startsAt.toISOString(), ends_at: new Date(+startsAt + duration * 60000).toISOString() },
  })
  if (error) return scheduleError(error.code)
  redirect(`/${slug}/calendar/${data}`)
}

export async function moveAppointment(slug: string, id: string, expected: string, date: string, hour?: string): Promise<FormState> {
  const { db, studio, role } = await requireStudio(slug)
  const parsed = z.object({ id: identifier, expected: z.iso.datetime({ offset: true }), date: z.iso.date(),
    hour: z.iso.time({ precision: -1 }).optional() }).safeParse({ id, expected, date, hour })
  if (role === "detailer" || !parsed.success) return { error: "You cannot move this appointment." }
  const start = wallTime(date, hour ?? localDateTime(new Date(expected), studio.timezone).slice(11), studio.timezone)
  if (!start) return { error: "The target time does not exist in the studio's time zone." }

  const { data, error } = await db.rpc("move_appointment", {
    target_studio: studio.id, target_appointment: id, expected_start: expected, new_start: start.toISOString(),
  })
  if (error) return scheduleError(error.code)
  if (!data) return { error: "This appointment changed. Refresh the calendar and try again." }
  revalidatePath(`/${slug}/calendar`)
  return { notice: "Appointment moved." }
}

export async function advanceAppointment(slug: string, id: string, status: string, _: FormState): Promise<FormState> {
  const { db, studio, role } = await requireStudio(slug)
  if (role !== "detailer" || !identifier.safeParse(id).success || !z.enum(appointmentStatuses).safeParse(status).success) {
    return { error: "You cannot change this appointment." }
  }

  const { data, error } = await db.rpc("change_assigned_appointment", {
    target_studio: studio.id, target_appointment: id, new_status: status,
  })
  if (error || !data) return { error: "Unable to change this appointment's status." }
  revalidatePath(`/${slug}/calendar/${id}`)
  return { notice: "Appointment updated." }
}
