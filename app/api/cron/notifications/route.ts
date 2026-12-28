import { timingSafeEqual } from "node:crypto"
import { processNotifications } from "@/lib/notifications"

export const maxDuration = 60

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  const token = request.headers.get("authorization") ?? ""
  if (!secret) return new Response(null, { status: 503 })
  const expected = Buffer.from(`Bearer ${secret}`)
  const actual = Buffer.from(token)
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return new Response(null, { status: 401 })

  return Response.json(await processNotifications(), { headers: { "Cache-Control": "no-store" } })
}
