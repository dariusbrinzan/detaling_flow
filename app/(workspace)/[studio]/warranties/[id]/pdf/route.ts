import { notFound } from "next/navigation"
import { studioLogo } from "@/lib/documents/images"
import { warrantyPdf } from "@/lib/documents/warranty-pdf"
import { identifier } from "@/lib/forms"
import { requireStudio } from "@/lib/workspace"

export async function GET(request: Request, { params }: { params: Promise<{ studio: string; id: string }> }) {
  const { studio: slug, id } = await params
  const { studio, db } = await requireStudio(slug)
  if (!identifier.safeParse(id).success) notFound()
  const [record, branding] = await Promise.all([
    db.from("warranties").select("*").eq("studio_id", studio.id).eq("id", id).maybeSingle(),
    db.from("studios").select("name, brand_color, email, phone, address, logo_path").eq("id", studio.id).single(),
  ])
  if (record.error || branding.error) throw new Error("Unable to load warranty certificate", { cause: record.error || branding.error })
  if (!record.data || !branding.data) notFound()
  const link = new URL(`/verify/${record.data.public_token}`, process.env.APP_URL ?? request.url).toString()
  const logo = await studioLogo(db, studio.id, branding.data.logo_path)
  return warrantyPdf(record.data, branding.data, studio.timezone, link, logo)
}
