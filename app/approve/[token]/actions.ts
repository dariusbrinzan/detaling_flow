"use server"

import { revalidatePath } from "next/cache"
import { publicClient } from "@/lib/documents/quote-data"
import { identifier, type FormState } from "@/lib/forms"

export async function respond(token: string, approve: boolean, _: FormState, form: FormData): Promise<FormState> {
  if (!identifier.safeParse(token).success || (approve && form.get("agreement") !== "on")) {
    return { error: "Confirm the quotation terms before accepting." }
  }
  const { data, error } = await publicClient().rpc("respond_to_quote", { link_token: token, approved: approve })
  if (error || !data) return { error: "This quotation is no longer available for a response." }
  revalidatePath(`/approve/${token}`)
  return { notice: approve ? "Quotation accepted." : "Quotation declined." }
}
