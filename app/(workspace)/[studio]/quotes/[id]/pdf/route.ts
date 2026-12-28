import { getQuote } from "@/lib/documents/quote-data"
import { pdfResponse, quotationPdf } from "@/lib/documents/pdf"

export async function GET(_: Request, { params }: { params: Promise<{ studio: string; id: string }> }) {
  const { studio, id } = await params
  const { document } = await getQuote(studio, id)
  return pdfResponse(quotationPdf(document), `quote-Q-${document.number}.pdf`)
}
