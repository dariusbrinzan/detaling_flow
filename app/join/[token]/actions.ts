"use server"

import { redirect } from "next/navigation"
import { identifier, type FormState } from "@/lib/forms"
import { getSession } from "@/lib/workspace"

export async function accept(token: string, _: FormState): Promise<FormState> {
  if (!identifier.safeParse(token).success) return { error: "This invitation link is invalid." }
  const { db } = await getSession()
  const { data: slug, error } = await db.rpc("accept_team_invite", { invite_token: token })
  if (error || !slug) return { error: "The invitation expired or belongs to a different verified email address." }
  redirect(`/${slug}`)
}
