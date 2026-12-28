"use server"

import { redirect } from "next/navigation"
import { z } from "zod"
import { serverClient } from "@/lib/supabase/server"
import { supabaseConfig } from "@/lib/supabase/env"
import { invitationPath } from "@/lib/auth-navigation"
import { getSession } from "@/lib/workspace"

const credentials = z.object({ email: z.email().max(254), password: z.string().min(8).max(128) })

export type AuthState = { error?: string; notice?: string }

export async function authenticate(_: AuthState, form: FormData): Promise<AuthState> {
  const result = credentials.safeParse({ email: form.get("email"), password: form.get("password") })
  if (!result.success) return { error: "Enter a valid email address and a password of at least eight characters." }
  if (!supabaseConfig()) return { error: "Supabase settings are required to sign in." }

  const db = await serverClient()
  const next = invitationPath(form.get("next"))
  if (form.get("intent") === "register") {
    if (process.env.DETAILFLOW_DEMO_MODE === "true") return { error: "Use the Apex demo to explore this environment." }
    const origin = process.env.APP_URL
    if (!origin) return { error: "The application URL is required for registration." }
    const callback = new URL("/auth/callback", origin)
    if (next) callback.searchParams.set("next", next)
    const { data, error } = await db.auth.signUp({ ...result.data, options: { emailRedirectTo: callback.toString() } })
    if (error) return { error: error.status === 429 ? "Too many attempts. Try again shortly." : "Registration could not be completed. Check your credentials and try again." }
    if (!data.session) return { notice: "Check your inbox for the confirmation link." }
  } else {
    const { error } = await db.auth.signInWithPassword(result.data)
    if (error) return { error: error.status === 429 ? "Too many attempts. Try again shortly." : "Sign-in failed. Check your credentials and confirm your email." }
  }
  redirect(next ?? "/")
}

const studioInput = z.object({
  name: z.string().trim().min(1).max(120),
  slug: z.string().trim().regex(/^[a-z0-9][a-z0-9-]{2,62}$/)
    .refine((value) => !["setup", "auth", "api", "book", "portal", "approve", "verify", "join", "demo", "sign-in"].includes(value)),
  displayName: z.string().trim().min(1).max(120),
})

export async function setupStudio(_: AuthState, form: FormData): Promise<AuthState> {
  const { db } = await getSession()
  const parsed = studioInput.safeParse({ name: form.get("name"), slug: form.get("slug"), displayName: form.get("displayName") })
  if (!parsed.success) return { error: "Enter both names and a unique workspace URL with 3–63 lowercase letters, digits or hyphens." }
  const { error } = await db.rpc("create_studio", {
    studio_name: parsed.data.name, studio_slug: parsed.data.slug, staff_name: parsed.data.displayName,
  })
  if (error) return { error: error.code === "23505" ? "That workspace URL is already in use." : "Studio creation failed. Try again." }
  redirect(`/${parsed.data.slug}`)
}

export async function signOut() {
  const db = await serverClient()
  const { error } = await db.auth.signOut({ scope: "local" })
  if (error) throw new Error("Sign-out failed", { cause: error })
  redirect("/sign-in")
}

export async function exploreDemo(_: AuthState): Promise<AuthState> {
  const { DETAILFLOW_DEMO_MODE, DEMO_EMAIL, DEMO_PASSWORD } = process.env
  if (DETAILFLOW_DEMO_MODE !== "true" || !DEMO_EMAIL || !DEMO_PASSWORD || !supabaseConfig()) {
    return { error: "The demo workspace is unavailable." }
  }

  const db = await serverClient()
  const { error } = await db.auth.signInWithPassword({ email: DEMO_EMAIL, password: DEMO_PASSWORD })
  if (error) return { error: "The demo workspace is unavailable. Try again shortly." }
  redirect("/apex-auto-detailing")
}
