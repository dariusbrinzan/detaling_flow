"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { appointmentStatuses } from "@/lib/calendar"
import { fields, formError, identifier, minorUnits, optionalId, type FormState } from "@/lib/forms"
import { paymentMethods } from "@/lib/documents/quote"
import { requireStudio } from "@/lib/workspace"

export async function updateOrder(slug: string, id: string, _: FormState, form: FormData): Promise<FormState> {
  const { db, studio } = await requireStudio(slug)
  const parsed = z.object({ status: z.enum(appointmentStatuses), employee: optionalId }).safeParse(fields(form))
  if (!parsed.success) return formError(parsed.error)
  if (!identifier.safeParse(id).success) return { error: "Work order not found." }

  const { data, error } = await db.rpc("update_work_order", {
    target_studio: studio.id, target_order: id, next_status: parsed.data.status, assigned_employee: parsed.data.employee,
  })
  if (error || !data) return { error: "This status change or assignment is unavailable." }
  revalidatePath(`/${slug}/work-orders/${id}`)
  return { notice: "Work order updated." }
}

export async function recordPayment(slug: string, id: string, requestId: string, _: FormState, form: FormData): Promise<FormState> {
  const { db, studio, role } = await requireStudio(slug)
  if (role === "detailer" || !identifier.safeParse(id).success || !identifier.safeParse(requestId).success) return { error: "You cannot record payment for this work order." }

  const parsed = z.object({ amount: minorUnits.pipe(z.number().positive()), method: z.enum(paymentMethods) }).safeParse(fields(form))
  if (!parsed.success) return formError(parsed.error)

  const { data, error } = await db.rpc("record_payment", {
    target_studio: studio.id, target_order: id, payment_id: requestId, amount: parsed.data.amount, payment_method: parsed.data.method,
  })
  if (error || !data) return { error: "The payment could not be recorded. Check the outstanding balance." }
  revalidatePath(`/${slug}/work-orders/${id}`)
  return { notice: "Payment recorded." }
}

export async function assignLocation(slug: string, id: string, _: FormState, form: FormData): Promise<FormState> {
  const { db, role, studio } = await requireStudio(slug)
  const parsed = optionalId.safeParse(form.get("location"))
  if (role === "detailer" || !identifier.safeParse(id).success || !parsed.success) return { error: "Choose an available work order location." }
  const { data, error } = await db.rpc("assign_work_location", { target_studio: studio.id, target_order: id, next_location: parsed.data })
  if (error || !data) return { error: "Unable to update the work order location." }
  revalidatePath(`/${slug}/work-orders/${id}`)
  return { notice: "Location updated." }
}
