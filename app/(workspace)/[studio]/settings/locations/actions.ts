"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { fields, formError, identifier, optionalText, text, type FormState } from "@/lib/forms"
import { requireStudio } from "@/lib/workspace"

export async function saveLocation(slug: string, id: string | null, _: FormState, form: FormData): Promise<FormState> {
  const { db, role, studio } = await requireStudio(slug)
  if ((role !== "owner" && role !== "manager") || (id && !identifier.safeParse(id).success)) return { error: "You cannot manage this location." }
  const parsed = z.object({ name: text(120), address: optionalText(300) }).safeParse(fields(form))
  if (!parsed.success) return formError(parsed.error)

  const query = id ? db.from("locations").update(parsed.data).eq("studio_id", studio.id).eq("id", id)
    : db.from("locations").insert({ ...parsed.data, studio_id: studio.id })
  const { error } = await query.select("id").single()
  if (error) return { error: error.code === "P0003" ? "An active Business plan is required to add another location." : "Unable to save location." }
  revalidatePath(`/${slug}/settings/locations`)
  return { notice: "Location saved." }
}
