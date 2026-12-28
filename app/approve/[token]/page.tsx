import { getTranslation } from "@/lib/translate-server"
import type { Metadata } from "next"
import { RecordForm } from "@/components/record-form"
import { QuoteSummary } from "@/components/quote-summary"
import { getPublicQuote } from "@/lib/documents/quote-data"
import { statusLabel } from "@/lib/format"
import { respond } from "./actions"

export const metadata: Metadata = { title: "Customer quotation", referrer: "no-referrer", robots: "noindex, nofollow" }

export default async function ApproveQuote({ params }: { params: Promise<{ token: string }> }) {
  const t = await getTranslation()
  const { token } = await params
  const doc = await getPublicQuote(token)

  return <main className="mx-auto max-w-3xl px-4 py-8 sm:py-12">
    <p className="mb-2 text-sm font-semibold text-primary">{doc.studio.name}</p>
    <h1 className="mb-1 text-3xl font-semibold tracking-tight">{t("Quotation Q-")}{doc.number}</h1>
    <p className="mb-5 text-sm text-muted-foreground">{doc.status === "sent" ? t("Awaiting your response") : t(statusLabel(doc.status))}</p>
    <div className="panel space-y-5 p-4 sm:p-6">
      <QuoteSummary doc={doc} />
      {doc.status === "sent" && <div className="flex flex-wrap items-end gap-3 border-t border-border pt-4">
        <RecordForm action={respond.bind(null, token, true)} label={t("Accept quotation")}>
          <label className="flex items-start gap-2 text-sm"><input className="mt-0.5" name="agreement" type="checkbox" required />{t("I accept the listed services, total price and terms.")}</label>
        </RecordForm>
        <RecordForm compact action={respond.bind(null, token, false)} label={t("Decline quotation")} />
      </div>}
    </div>
  </main>
}
