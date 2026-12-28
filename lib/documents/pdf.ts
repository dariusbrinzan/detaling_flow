import "server-only"
import pdfmake from "pdfmake"
import { join } from "node:path"
import type { Content, TDocumentDefinitions } from "pdfmake/interfaces"
import { money, statusLabel } from "@/lib/format"
import type { DocumentStudio, QuoteDocument } from "./quote"

const fonts = join(process.cwd(), "node_modules/pdfmake/build/fonts/Roboto")
const roboto = {
  normal: join(fonts, "Roboto-Regular.ttf"),
  bold: join(fonts, "Roboto-Medium.ttf"),
  italics: join(fonts, "Roboto-Italic.ttf"),
  bolditalics: join(fonts, "Roboto-MediumItalic.ttf"),
}
pdfmake.addFonts({ Roboto: roboto })
pdfmake.setUrlAccessPolicy(() => false)
pdfmake.setLocalAccessPolicy((path) => Object.values(roboto).includes(path))

export function studioHeader(studio: DocumentStudio, title: string, number: string, logo?: string): Content {
  return [
    ...(logo ? [{ image: logo, fit: [115, 48] as [number, number], margin: [0, 0, 0, 8] as [number, number, number, number] }] : []),
    { text: studio.name, fontSize: 13, bold: true, color: studio.brand_color },
    { text: [studio.address, studio.email, studio.phone].filter(Boolean).join(" · "), fontSize: 9, color: "#536174", margin: [0, 3, 0, 18] },
    { text: title, fontSize: 25, bold: true },
    { text: number, fontSize: 11, color: "#536174", margin: [0, 3, 0, 15] },
  ]
}

export async function pdfResponse(content: Content, fileName: string) {
  const definition: TDocumentDefinitions = {
    content, pageSize: "A4", pageMargins: [40, 40, 40, 40],
    defaultStyle: { font: "Roboto", fontSize: 10, color: "#182230" },
    footer: (page, total) => ({ text: `${page} / ${total}`, alignment: "right", margin: [40, 10, 40, 0], fontSize: 8 }),
  }
  const bytes = await pdfmake.createPdf(definition).getBuffer()
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
    },
  })
}

export function quotationPdf(document: QuoteDocument, order?: { number: number; paid_minor: number; status: string }, logo?: string): Content {
  const { recipient, currency, totals, studio, items, terms } = document
  const totalRows: [string, string][] = [
    ["Subtotal", money(totals.subtotal, currency)],
    ["Discount", money(totals.discount, currency)],
    ["VAT", money(totals.tax, currency)],
    ["Total", money(totals.total, currency)],
    ["Requested deposit", money(document.deposit_minor, currency)],
  ]
  if (order) {
    totalRows.push(["Paid", money(order.paid_minor, currency)], ["Balance", money(totals.total - order.paid_minor, currency)])
  }
  return [
    studioHeader(studio, order ? "Work order" : "Quotation", order ? `WO-${order.number} · Quote Q-${document.number}` : `Q-${document.number}`, logo),
    { text: [recipient.customer, recipient.email, recipient.phone].filter(Boolean).join(" · "), bold: true },
    { text: [recipient.make, recipient.model, recipient.plate, recipient.vin].filter(Boolean).join(" · "), margin: [0, 4, 0, 4] },
    { text: statusLabel(order?.status ?? document.status), color: "#536174", margin: [0, 0, 0, 14] },
    {
      table: { headerRows: 1, widths: ["*", 34, 72, 38], body: [
        [{ text: "Service", bold: true }, { text: "Qty", bold: true }, { text: "Unit price", bold: true }, { text: "VAT", bold: true }],
        ...items.map((item) => [item.description, String(item.quantity), money(item.unit_price_minor, currency), `${item.tax_bps / 100}%`]),
      ] },
      layout: "lightHorizontalLines",
    },
    { margin: [0, 14, 0, 12], table: { widths: ["*", "auto"], body: totalRows }, layout: "noBorders" },
    ...(terms ? [{ text: "Terms and conditions", bold: true, margin: [0, 8, 0, 3] as [number, number, number, number] }, { text: terms }] : []),
  ]
}
