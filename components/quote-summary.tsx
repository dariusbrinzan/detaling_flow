import { money } from "@/lib/format"
import type { QuoteDocument } from "@/lib/documents/quote"

export function QuoteSummary({ doc }: { doc: QuoteDocument }) {
  const { recipient, currency, totals } = doc
  return <div className="space-y-4">
    <div className="text-sm">
      <p className="font-medium">{recipient.customer}</p>
      <p className="text-muted-foreground">{[recipient.make, recipient.model, recipient.plate].filter(Boolean).join(" · ")}</p>
    </div>
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="data-table">
        <thead><tr><th>Service</th><th>Qty</th><th>Unit price</th><th>VAT</th></tr></thead>
        <tbody>{doc.items.map((item, index) => <tr key={index}>
          <td>{item.description}</td><td>{item.quantity}</td><td className="whitespace-nowrap">{money(item.unit_price_minor, currency)}</td><td>{item.tax_bps / 100}%</td>
        </tr>)}</tbody>
      </table>
    </div>
    <dl className="ml-auto grid max-w-sm grid-cols-2 gap-2 text-sm">
      <dt>Subtotal</dt><dd className="text-right">{money(totals.subtotal, currency)}</dd>
      <dt>Discount</dt><dd className="text-right">{money(totals.discount, currency)}</dd>
      <dt>VAT</dt><dd className="text-right">{money(totals.tax, currency)}</dd>
      <dt className="font-semibold">Total</dt><dd className="text-right font-semibold">{money(totals.total, currency)}</dd>
      <dt>Requested deposit</dt><dd className="text-right">{money(doc.deposit_minor, currency)}</dd>
    </dl>
    {doc.terms && <div className="border-t border-border pt-3 text-sm">
      <h3 className="mb-2 font-semibold">Terms and conditions</h3><p className="whitespace-pre-wrap">{doc.terms}</p>
    </div>}
  </div>
}
