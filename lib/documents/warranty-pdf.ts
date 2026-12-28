import "server-only"
import type { Content } from "pdfmake/interfaces"
import { localDateTime } from "@/lib/calendar"
import { statusLabel } from "@/lib/format"
import { pdfResponse, studioHeader } from "./pdf"
import type { DocumentStudio } from "./quote"
import { warrantyStatus, warrantyTypes, type Warranty } from "./warranty"

export function warrantyPdf(warranty: Warranty, branding: DocumentStudio, timezone: string, link: string, logo?: string) {
  const { recipient } = warranty
  const today = localDateTime(new Date(), timezone).slice(0, 10)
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
    studioHeader(branding, "Warranty certificate", `W-${warranty.number}`, logo),
    { table: { widths: [120, "*"], body: Object.entries(details) }, layout: "lightHorizontalLines" },
    ...Object.entries({ "Protected panels": warranty.panels, "Warranty terms": warranty.terms, "Maintenance requirements": warranty.maintenance_requirements })
      .flatMap(([heading, body]): Content[] => body ? [{ text: heading, bold: true, margin: [0, 12, 0, 3] }, { text: body }] : []),
    { margin: [0, 17, 0, 0], columns: [
      { qr: link, fit: 104, width: 120 },
      { stack: [{ text: "Verify this certificate", bold: true }, { text: link, link, color: branding.brand_color, margin: [0, 6, 0, 0] }] },
    ] },
  ]
  return pdfResponse(content, `warranty-W-${warranty.number}.pdf`)
}
