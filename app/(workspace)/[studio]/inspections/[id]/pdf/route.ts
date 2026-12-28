import { notFound } from "next/navigation"
import type { Content } from "pdfmake/interfaces"
import { inspectionStage, signaturePath, vehicleOutline, type Inspection } from "@/lib/documents/inspection"
import { documentImage, studioLogo } from "@/lib/documents/images"
import { pdfResponse, studioHeader } from "@/lib/documents/pdf"
import { dateTime, statusLabel } from "@/lib/format"
import { identifier } from "@/lib/forms"
import { requireStudio } from "@/lib/workspace"

export async function GET(_: Request, { params }: { params: Promise<{ studio: string; id: string }> }) {
  const { studio: slug, id } = await params
  const { studio, db } = await requireStudio(slug)
  if (!identifier.safeParse(id).success) notFound()
  const [record, branding, files] = await Promise.all([
    db.from("inspections").select("*, vehicles(make, model, plate)").eq("studio_id", studio.id).eq("id", id).maybeSingle(),
    db.from("studios").select("name, brand_color, email, phone, address, logo_path").eq("id", studio.id).single(),
    db.from("customer_files").select("object_path, file_name").eq("studio_id", studio.id).eq("inspection_id", id).limit(12),
  ])
  const error = record.error || branding.error || files.error
  if (error) throw new Error("Unable to load inspection report", { cause: error })
  if (!record.data || !branding.data) notFound()
  const report: Inspection = record.data
  const car = record.data.vehicles as { make: string; model: string; plate: string | null } | null
  const markers = report.damage.map((item, index) => `<circle cx="${Number(item.x) * 3.6}" cy="${Number(item.y) * 4.5}" r="11" fill="#245cda"/><text x="${Number(item.x) * 3.6}" y="${Number(item.y) * 4.5 + 4}" fill="white" text-anchor="middle" font-size="12">${index + 1}</text>`).join("")
  const signature = report.signature.map((stroke) => `<path d="${signaturePath(stroke)}" fill="none" stroke="#111827" stroke-width="2"/>`).join("")
  const photos: Content[] = []
  for (const file of files.data ?? []) {
    const photo = await documentImage(db, "customer-files", file.object_path, 820)
    photos.push({ text: file.file_name, margin: [0, 6, 0, 2] })
    if (photo) photos.push({ image: photo, fit: [320, 220] })
  }
  const logo = await studioLogo(db, studio.id, branding.data.logo_path)
  return pdfResponse([
    studioHeader(branding.data, `${inspectionStage[report.stage]} inspection`, `Vehicle report · ${id.slice(0, 8)}`, logo),
    { text: [car?.make, car?.model, car?.plate].filter(Boolean).join(" · "), bold: true },
    { text: `${dateTime(report.created_at, studio.timezone, studio.locale)} · Odometer ${report.mileage}`, margin: [0, 4, 0, 10] },
    { columns: [
      { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="450" viewBox="0 0 360 450"><path d="${vehicleOutline}" fill="none" stroke="#344054" stroke-width="3"/>${markers}</svg>`, fit: [150, 195], width: 170 },
      { stack: [{ text: "Marked damage", bold: true }, { ol: report.damage.map((item) => `${statusLabel(item.type)} · ${statusLabel(item.severity)} · ${item.description}`) },
        { text: "Checklist", bold: true, margin: [0, 8, 0, 2] }, { ul: report.checklist }] },
    ] },
    { text: report.comments, margin: [0, 8, 0, 5] },
    { text: `Signed by ${report.signed_by}`, bold: true },
    { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="500" height="160" viewBox="0 0 500 160">${signature}</svg>`, fit: [280, 100] },
    ...photos,
  ], `inspection-${report.stage}-${id.slice(0, 8)}.pdf`)
}
