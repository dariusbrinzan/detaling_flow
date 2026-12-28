import type { QuoteRecipient } from "./quote"

export const warrantyTypes = { ppf: "Paint Protection Film", ceramic: "Ceramic coating", tint: "Window tinting", wrap: "Car wrapping" } as const
export type WarrantyType = keyof typeof warrantyTypes

export type Warranty = {
  id: string
  number: number
  type: WarrantyType
  manufacturer: string
  product: string
  batch: string
  installed_on: string
  expires_on: string
  maintenance_on: string | null
  panels: string
  terms: string
  maintenance_requirements: string
  installer: string
  public_token: string
  revoked_at: string | null
  recipient: QuoteRecipient
}

export function warrantyStatus(warranty: Pick<Warranty, "revoked_at" | "expires_on" | "installed_on">, today: string) {
  if (warranty.revoked_at) return "revoked"
  if (warranty.expires_on < today) return "expired"
  if (warranty.installed_on > today) return "scheduled"
  return "active"
}
