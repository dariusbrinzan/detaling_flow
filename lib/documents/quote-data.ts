import "server-only"
import { notFound } from "next/navigation"
import { createClient } from "@supabase/supabase-js"
import { identifier } from "@/lib/forms"
import { allowRequest } from "@/lib/security/rate-limit"
import { adminClient } from "@/lib/supabase/admin"
import { supabaseConfig } from "@/lib/supabase/env"
import { requireStudio } from "@/lib/workspace"
import type { DocumentStudio, QuoteDocument } from "./quote"

export function publicClient() {
  const config = supabaseConfig()
  if (!config) notFound()
  return createClient(config.url, config.key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
}

export async function getPublicQuote(token: string): Promise<QuoteDocument> {
  if (!identifier.safeParse(token).success || !(await allowRequest("quote-view", 120, 60))) notFound()
  const { data, error } = await adminClient().rpc("get_public_quote", { link_token: token })
  if (error) throw new Error("Unable to load public quotation", { cause: error })
  if (!data) notFound()
  return data
}

export async function getQuote(slug: string, id: string) {
  const { db, studio, role } = await requireStudio(slug)
  if (!identifier.safeParse(id).success) notFound()
  const [record, total, branding] = await Promise.all([
    db.from("quotes").select("*, quote_items(*)").eq("studio_id", studio.id).eq("id", id).maybeSingle(),
    db.rpc("quote_totals", { target_studio: studio.id, target_quote: id }),
    db.from("studios").select("name, brand_color, email, phone, address, logo_path").eq("id", studio.id).single(),
  ])
  const error = record.error || total.error || branding.error
  if (error) throw new Error("Unable to load quotation", { cause: error })
  if (!record.data || !branding.data) notFound()
  const document: QuoteDocument = {
    ...record.data,
    studio: branding.data as DocumentStudio,
    totals: total.data,
    items: record.data.quote_items.toSorted((a: { position: number }, b: { position: number }) => a.position - b.position),
  }
  return { document, record: record.data, role, studio, db }
}
