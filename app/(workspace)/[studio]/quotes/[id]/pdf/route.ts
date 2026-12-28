import { studioLogo } from "@/lib/documents/images"
import { getQuote } from "@/lib/documents/quote-data"
import { pdfResponse, quotationPdf } from "@/lib/documents/pdf"

export async function GET(_: Request, { params }: { params: Promise<{ studio: string; id: string }> }) {
  const { studio, id } = await params
  const { document, db, studio: current } = await getQuote(studio, id)
  const logo = await studioLogo(db, current.id, document.studio.logo_path)
  return pdfResponse(quotationPdf(document, undefined, logo), `quote-Q-${document.number}.pdf`)
}
