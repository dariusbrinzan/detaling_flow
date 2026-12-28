import "server-only"
import { createClient } from "@supabase/supabase-js"
import { supabaseConfig } from "./env"

export function adminClient() {
  const config = supabaseConfig()
  const key = process.env.SUPABASE_SECRET_KEY
  if (!config || !key) throw new Error("The Supabase server key is missing")
  return createClient(config.url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
}
