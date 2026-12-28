"use server"

import { redirect } from "next/navigation"
import { z } from "zod"
import { checklist, damageSchema, signatureSchema } from "@/lib/documents/inspection"
import { fields, formError, identifier, notes, text, type FormState } from "@/lib/forms"
import { requireStudio } from "@/lib/workspace"

const input = z.object({
  vehicle_id: identifier, stage: z.enum(["check-in", "check-out"]),
  mileage: z.coerce.number().int().min(0).max(100000000), comments: notes, signed_by: text(160),
  checklist: z.array(z.enum(checklist)).max(checklist.length), damage: z.array(damageSchema).max(30), signature: signatureSchema,
})

export async function saveInspection(slug: string, _: FormState, form: FormData): Promise<FormState> {
  const { db, studio } = await requireStudio(slug)
  let damage: unknown
  let signature: unknown
  try {
    damage = JSON.parse(String(form.get("damage")))
    signature = JSON.parse(String(form.get("signature")))
  } catch {
    return { error: "The condition diagram or signature could not be read." }
  }
  const parsed = input.safeParse({ ...fields(form), damage, signature, checklist: form.getAll("checklist") })
  if (!parsed.success) return formError(parsed.error)

  const { data: vehicle } = await db.from("vehicles").select("customer_id").eq("studio_id", studio.id).eq("id", parsed.data.vehicle_id).maybeSingle()
  if (!vehicle) return { error: "Choose a vehicle registered with this studio." }
  const { data, error } = await db.rpc("save_inspection", { target_studio: studio.id, payload: { ...parsed.data, customer_id: vehicle.customer_id } })
  if (error || !data) return { error: "Unable to save the inspection." }
  redirect(`/${slug}/inspections/${data}`)
}
