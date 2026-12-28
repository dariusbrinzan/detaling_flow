import { identifier } from "@/lib/forms"
import { allowRequest } from "@/lib/security/rate-limit"
import { adminClient } from "@/lib/supabase/admin"

export async function GET(_: Request, { params }: { params: Promise<{ token: string; id: string }> }) {
  const { token, id } = await params
  if (!identifier.safeParse(token).success || !identifier.safeParse(id).success || !(await allowRequest("portal-photo", 120, 60))) {
    return new Response(null, { status: 404 })
  }
  const db = adminClient()
  const { data: path } = await db.rpc("portal_photo", { link_token: token, photo_id: id })
  if (!path) return new Response(null, { status: 404 })
  const { data } = await db.storage.from("customer-files").createSignedUrl(path, 60)
  if (!data) return new Response(null, { status: 404 })
  return new Response(null, { status: 303, headers: {
    Location: data.signedUrl, "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer",
  } })
}
