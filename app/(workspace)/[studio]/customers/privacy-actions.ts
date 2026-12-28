"use server"

import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { identifier, type FormState } from "@/lib/forms"
import { requireStudio } from "@/lib/workspace"

export async function eraseCustomer(slug: string, id: string, _: FormState, form: FormData): Promise<FormState> {
  const { studio, role, db } = await requireStudio(slug)
  if ((role !== "owner" && role !== "manager") || !identifier.safeParse(id).success) return { error: "You cannot delete this customer." }
  if (form.get("confirm") !== "DELETE") return { error: "Type DELETE to confirm deletion." }
  const { data: paths, error } = await db.rpc("start_customer_deletion", { target_studio: studio.id, target_customer: id })
  if (error || !Array.isArray(paths)) return { error: "Unable to start customer deletion." }
  revalidatePath(`/${slug}/customers/${id}`)

  for (let offset = 0; offset < paths.length; offset += 50) {
    const { error: storageError } = await db.storage.from("customer-files").remove(paths.slice(offset, offset + 50))
    if (storageError) return { error: "The customer was archived. Retry deletion to finish removing uploaded files." }
  }
  const { data, error: deleteError } = await db.rpc("finish_customer_deletion", { target_studio: studio.id, target_customer: id })
  if (deleteError || !data) return { error: "Customer deletion is incomplete. Retry to finish." }
  redirect(`/${slug}/customers`)
}
