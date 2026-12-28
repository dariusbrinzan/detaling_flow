import "server-only"
import { createHash } from "node:crypto"
import { isIP } from "node:net"
import { headers } from "next/headers"
import { adminClient } from "@/lib/supabase/admin"

export async function allowRequest(scope: string, limit: number, windowSeconds: number) {
  const incoming = await headers()
  const clientAddress = (process.env.VERCEL ? incoming.get("x-vercel-forwarded-for") : incoming.get("x-forwarded-for"))
    ?.split(",")[0]?.trim()
  const ip = clientAddress && isIP(clientAddress) ? clientAddress : "unknown"
  const salt = process.env.RATE_LIMIT_SALT ?? process.env.SUPABASE_SECRET_KEY
  if (!salt) return false
  const subject = createHash("sha256").update(scope).update(":").update(ip).update(":").update(salt).digest("hex")
  const { data, error } = await adminClient().rpc("consume_rate_limit", { subject, maximum: limit, window_seconds: windowSeconds })
  if (error) console.error("Rate limit unavailable", error.code)
  return !error && data === true
}
