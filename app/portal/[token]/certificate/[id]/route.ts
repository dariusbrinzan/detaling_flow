import { studioLogo } from "@/lib/documents/images"
import { warrantyPdf } from "@/lib/documents/warranty-pdf"
import { identifier } from "@/lib/forms"
import { allowRequest } from "@/lib/security/rate-limit"
import { adminClient } from "@/lib/supabase/admin"

export async function GET(request: Request, { params }: { params: Promise<{ token: string; id: string }> }) {
  const { token, id } = await params
  if (!identifier.safeParse(token).success || !identifier.safeParse(id).success || !(await allowRequest("portal-certificate", 30, 60))) {
    return new Response(null, { status: 404 })
  }
  const db = adminClient()
  const { data } = await db.rpc("portal_certificate", { link_token: token, warranty_id: id })
  if (!data) return new Response(null, { status: 404 })
  const link = new URL(`/verify/${data.warranty.public_token}`, process.env.APP_URL ?? request.url).toString()
  const logo = await studioLogo(db, data.warranty.studio_id, data.studio.logo_path)
  return warrantyPdf(data.warranty, data.studio, data.timezone, link, logo)
}
