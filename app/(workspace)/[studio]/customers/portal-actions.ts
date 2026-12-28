"use server"

import { revalidatePath } from "next/cache"
import { identifier, type FormState } from "@/lib/forms"
import { requireStudio } from "@/lib/workspace"

export async function managePortal(slug: string, customer: string, create: boolean, _: FormState): Promise<FormState> {
  const { db, role, studio } = await requireStudio(slug)
  if (role === "detailer" || !identifier.safeParse(customer).success) return { error: "You cannot manage portal links for this customer." }
  const { data, error } = await db.rpc("manage_customer_portal", { target_studio: studio.id, target_customer: customer, create_link: create })
  if (error || !data) return { error: "Unable to update the portal link." }
  revalidatePath(`/${slug}/customers/${customer}`)
  return { notice: create ? "Portal link is ready to share." : "Portal link revoked." }
}
