import { notFound } from "next/navigation"
import type { Content } from "pdfmake/interfaces"
import { localDateTime } from "@/lib/calendar"
import { pdfResponse, studioHeader } from "@/lib/documents/pdf"
import { warrantyStatus, warrantyTypes, type Warranty } from "@/lib/documents/warranty"
import { statusLabel } from "@/lib/format"
import { identifier } from "@/lib/forms"
import { requireStudio } from "@/lib/workspace"

export async function GET(request: Request, { params }: { params: Promise<{ studio: string; id: string }> }) {
  const { studio: slug, id } = await params
  const { studio, db } = await requireStudio(slug)
  if (!identifier.safeParse(id).success) notFound()
  const [record, branding] = await Promise.all([
    db.from("warranties").select("*").eq("studio_id", studio.id).eq("id", id).maybeSingle(),
    db.from("studios").select("name, brand_color, email, phone, address").eq("id", studio.id).single(),
  ])
  if (record.error || branding.error) throw new Error("Unable to load warranty certificate", { cause: record.error || branding.error })
  if (!record.data || !branding.data) notFound()
  const warranty = record.data as Warranty
  const link = new URL(`/verify/${warranty.public_token}`, process.env.APP_URL ?? request.url).toString()
  const { recipient } = warranty
  const today = localDateTime(new Date(), studio.timezone).slice(0, 10)

  const details = {
    Customer: [recipient.customer, recipient.email, recipient.phone].filter(Boolean).join(" · "),
    Vehicle: [recipient.make, recipient.model, recipient.plate, recipient.vin].filter(Boolean).join(" · "),
    Coverage: warrantyTypes[warranty.type],
    Product: `${warranty.manufacturer} · ${warranty.product}`,
    "Batch or serial number": warranty.batch,
    Installed: warranty.installed_on,
    Expires: warranty.expires_on,
    "First maintenance": warranty.maintenance_on ?? "—",
    Installer: warranty.installer,
    Status: statusLabel(warrantyStatus(warranty, today)),
  }

  const content: Content = [
    studioHeader(branding.data, "Warranty certificate", `W-${warranty.number}`),
    { table: { widths: [120, "*"], body: Object.entries(details) }, layout: "lightHorizontalLines" },
    ...Object.entries({ "Protected panels": warranty.panels, "Warranty terms": warranty.terms, "Maintenance requirements": warranty.maintenance_requirements })
      .flatMap(([heading, body]): Content[] => body ? [{ text: heading, bold: true, margin: [0, 12, 0, 3] }, { text: body }] : []),
    { margin: [0, 17, 0, 0], columns: [
      { qr: link, fit: 104, width: 120 },
      { stack: [{ text: "Verify this certificate", bold: true }, { text: link, link, color: branding.data.brand_color, margin: [0, 6, 0, 0] }] },
    ] },
  ]
  return pdfResponse(content, `warranty-W-${warranty.number}.pdf`)
}
