"use server"

import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { z } from "zod"
import { fields, formError, identifier, notes, text, type FormState } from "@/lib/forms"
import { requireStudio } from "@/lib/workspace"

const issueInput = z.object({
  customer_id: identifier, vehicle_id: identifier,
  type: z.enum(["ppf", "ceramic", "tint", "wrap"]),
  manufacturer: text(160), product: text(160), batch: text(120), installer: text(160),
  installed_on: z.iso.date(),
  coverage_months: z.coerce.number().int().min(1).max(360),
  maintenance_months: z.union([z.literal("").transform(() => null), z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(1).max(120))]),
  panels: text(2000), terms: notes, maintenance_requirements: notes,
}).refine((value) => value.maintenance_months === null || value.maintenance_months <= value.coverage_months, {
  message: "The maintenance interval must fit within the warranty term.", path: ["maintenance_months"],
})

export async function issueWarranty(slug: string, _: FormState, form: FormData): Promise<FormState> {
  const { db, role, studio } = await requireStudio(slug)
  if (role === "detailer") return { error: "Your role cannot issue certificates." }
  const parsed = issueInput.safeParse(fields(form))
  if (!parsed.success) return formError(parsed.error)

  const { data, error } = await db.rpc("issue_warranty", { target_studio: studio.id, details: parsed.data })
  if (error || !data) return { error: "Unable to issue the warranty. Check the selected customer, vehicle and dates." }
  redirect(`/${slug}/warranties/${data}`)
}

export async function revokeWarranty(slug: string, id: string, _: FormState, form: FormData): Promise<FormState> {
  const { db, role, studio } = await requireStudio(slug)
  if ((role !== "owner" && role !== "manager") || !identifier.safeParse(id).success) return { error: "You cannot revoke this warranty." }
  if (form.get("confirm") !== "on") return { error: "Confirm that you want to revoke this warranty." }
  const { data, error } = await db.rpc("revoke_warranty", { target_studio: studio.id, target_warranty: id })
  if (error || !data) return { error: "Unable to revoke the warranty." }
  revalidatePath(`/${slug}/warranties/${id}`)
  return { notice: "Warranty revoked." }
}
