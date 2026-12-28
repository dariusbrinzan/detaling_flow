export type QuoteItem = {
  description: string
  quantity: number
  unit_price_minor: number
  tax_bps: number
  service_id?: string | null
}

export type QuoteTotals = { subtotal: number; discount: number; tax: number; total: number }

export type QuoteRecipient = {
  customer?: string
  email?: string | null
  phone?: string | null
  make?: string
  model?: string
  plate?: string | null
  vin?: string | null
}

export type DocumentStudio = {
  name: string
  brand_color: string
  email: string | null
  phone: string | null
  address: string | null
  logo_path?: string | null
}

export type QuoteDocument = {
  number: number
  status: string
  recipient: QuoteRecipient
  currency: string
  terms: string
  deposit_minor: number
  expires_at: string
  accepted_at: string | null
  studio: DocumentStudio
  totals: QuoteTotals
  items: QuoteItem[]
}

export const paymentMethods = ["cash", "card", "bank_transfer", "other"] as const
