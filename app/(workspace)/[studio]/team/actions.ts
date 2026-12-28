"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { fields, formError, identifier, text, type FormState } from "@/lib/forms"
import { readSchedule } from "@/lib/settings"
import { requireStudio } from "@/lib/workspace"

export async function invite(slug: string, _: FormState, form: FormData): Promise<FormState> {
  const { db, role, studio } = await requireStudio(slug)
  if (role !== "owner" && role !== "manager") return { error: "Your role cannot invite employees." }
  const parsed = z.object({ email: z.email().max(254), name: text(120), role: z.enum(["manager", "detailer", "receptionist"]) }).safeParse(fields(form))
  if (!parsed.success) return formError(parsed.error)

  const { data: token, error } = await db.rpc("invite_teammate", {
    target_studio: studio.id, invite_email: parsed.data.email, invite_name: parsed.data.name, invite_role: parsed.data.role,
  })
  if (error || !token) return { error: error?.code === "23505" ? "This employee already belongs to the studio." : "Unable to create the invitation." }
  revalidatePath(`/${slug}/team`)
  return { notice: "Invitation created. Share the link with the employee." }
}

export async function updateEmployee(slug: string, employee: string, remove: boolean, _: FormState, form: FormData): Promise<FormState> {
  const { db, role, studio } = await requireStudio(slug)
  if ((role !== "owner" && role !== "manager") || !identifier.safeParse(employee).success) return { error: "You cannot manage this employee." }
  if (remove && form.get("confirm") !== "on") return { error: "Confirm the employee’s removal." }
  const parsed = z.enum(["owner", "manager", "detailer", "receptionist"]).safeParse(form.get("role"))
  const schedule = remove ? {} : readSchedule(form)
  if (!parsed.success || !schedule) return { error: "Check the employee role and schedule." }

  const { data, error } = await db.rpc("manage_teammate", {
    target_studio: studio.id, target_user: employee, next_role: parsed.data, hours: schedule, remove_member: remove,
  })
  if (error || !data) return { error: "Unable to change this employee’s account." }
  revalidatePath(`/${slug}/team`)
  return { notice: remove ? "Employee removed." : "Employee updated." }
}
