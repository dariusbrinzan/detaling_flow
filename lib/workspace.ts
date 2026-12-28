import "server-only"
import { cache } from "react"
import { notFound, redirect } from "next/navigation"
import { serverClient } from "@/lib/supabase/server"
import { supabaseConfig } from "@/lib/supabase/env"

export type Role = "owner" | "manager" | "detailer" | "receptionist"

export const getSession = cache(async () => {
  if (!supabaseConfig()) redirect("/sign-in")
  const db = await serverClient()
  const { data } = await db.auth.getClaims()
  if (!data?.claims.sub) redirect("/sign-in")
  return { db, userId: data.claims.sub }
})

export const getWorkspaces = cache(async () => {
  const { db, userId } = await getSession()
  const { data, error } = await db.from("memberships").select("role, display_name, studios!inner(*)")
    .eq("user_id", userId).order("studio_id").overrideTypes<Array<{
      role: Role
      display_name: string
      studios: { id: string; name: string; slug: string; currency: string; timezone: string; locale: string; vat_bps: number }
    }>, { merge: false }>()
  if (error) throw new Error("Unable to load studios", { cause: error })
  return data
})

export const requireStudio = cache(async (slug: string) => {
  const { db, userId } = await getSession()
  const workspaces = await getWorkspaces()
  const membership = workspaces.find(({ studios }) => studios.slug === slug)
  if (!membership) notFound()
  return { db, userId, studio: membership.studios, role: membership.role, name: membership.display_name, workspaces }
})
