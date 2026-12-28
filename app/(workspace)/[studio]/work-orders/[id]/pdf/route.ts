import { studioLogo } from "@/lib/documents/images"
import { notFound } from "next/navigation"
import { pdfResponse, quotationPdf } from "@/lib/documents/pdf"
import { getQuote } from "@/lib/documents/quote-data"
import { identifier } from "@/lib/forms"
import { requireStudio } from "@/lib/workspace"

export async function GET(_: Request, { params }: { params: Promise<{ studio: string; id: string }> }) {
  const { studio: slug, id } = await params
  const { studio, db } = await requireStudio(slug)
  if (!identifier.safeParse(id).success) notFound()
  const { data, error } = await db.from("work_orders").select("number, quote_id, paid_minor, status")
    .eq("studio_id", studio.id).eq("id", id).maybeSingle()
  if (error) throw new Error("Unable to load the work order", { cause: error })
  if (!data) notFound()

  const { document } = await getQuote(slug, data.quote_id)
  const logo = await studioLogo(db, studio.id, document.studio.logo_path)
  return pdfResponse(quotationPdf(document, data, logo), `work-order-WO-${data.number}.pdf`)
}
