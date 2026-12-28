"use client"

import { useTranslation } from "@/components/language"
import { useState } from "react"
import { Plus, X } from "lucide-react"
import { Field, RecordForm } from "@/components/record-form"
import { Button } from "@/components/ui/button"
import type { QuoteItem } from "@/lib/documents/quote"
import type { FormState } from "@/lib/forms"

type Line = {
  key: number; service: string; description: string; quantity: string; price: string; tax: string
}

export function QuoteForm({ action, customers, vehicles, services, currency, vat, terms, record }: {
  action: (state: FormState, form: FormData) => Promise<FormState>
  customers: { id: string; full_name: string }[]
  vehicles: { id: string; customer_id: string; make: string; model: string; plate: string | null }[]
  services: { id: string; name: string; price_minor: number; tax_bps: number }[]
  currency: string
  vat: number
  terms: string
  record?: { customer_id: string; vehicle_id: string; discount_bps: number; deposit_minor: number; terms: string; items: QuoteItem[] }
}) {
  const t = useTranslation()
  const [customer, setCustomer] = useState(record?.customer_id ?? "")
  const [vehicle, setVehicle] = useState(record?.vehicle_id ?? "")
  const blank = (key: number): Line => ({ key, service: "", description: "", quantity: "1", price: "", tax: String(vat / 100) })
  const [lines, setLines] = useState<Line[]>(() => record?.items.map((item, index) => ({
    key: index, service: item.service_id ?? "", description: item.description,
    quantity: String(item.quantity), price: String(item.unit_price_minor / 100), tax: String(item.tax_bps / 100),
  })) ?? [blank(0)])

  function change(key: number, updates: Partial<Line>) {
    setLines((current) => current.map((line) => line.key === key ? { ...line, ...updates } : line))
  }

  return <RecordForm action={action} label={record ? t("Save draft") : t("Create draft")}>
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label={t("Customer")}><select className="control" name="customer_id" value={customer} required onChange={(event) => {
        setCustomer(event.target.value)
        setVehicle("")
      }}>
        <option value="" disabled>{t("Select customer")}</option>
        {customers.map((entry) => <option key={entry.id} value={entry.id}>{entry.full_name}</option>)}
      </select></Field>
      <Field label={t("Vehicle")}><select className="control" name="vehicle_id" value={vehicle} onChange={(event) => setVehicle(event.target.value)} required>
        <option value="" disabled>{t("Select vehicle")}</option>
        {vehicles.filter((entry) => entry.customer_id === customer).map((entry) => <option key={entry.id} value={entry.id}>{entry.make} {entry.model}{entry.plate && ` · ${entry.plate}`}</option>)}
      </select></Field>
    </div>
    <div className="space-y-3">
      {lines.map((line) => <div key={line.key} className="rounded-lg border border-border p-3">
        <div className="mb-3 flex items-end gap-2">
          <div className="flex-1"><Field label={t("Catalog service")}>
            <select className="control" name="service_id" value={line.service} onChange={(event) => {
              const service = services.find((item) => item.id === event.target.value)
              change(line.key, service ? {
                service: service.id, description: service.name, price: String(service.price_minor / 100), tax: String(service.tax_bps / 100),
              } : { service: "" })
            }}>
              <option value="">{t("Custom item")}</option>
              {services.map((service) => <option key={service.id} value={service.id}>{service.name}</option>)}
            </select>
          </Field></div>
          <Button type="button" size="icon" variant="outline" aria-label={t("Remove item")} onClick={() => setLines(lines.filter((item) => item.key !== line.key))} disabled={lines.length === 1}><X /></Button>
        </div>
        <Field label={t("Description")}><input className="control" name="description" value={line.description} onChange={(event) => change(line.key, { description: event.target.value })} maxLength={300} required /></Field>
        <div className="mt-3 grid grid-cols-3 gap-3">
          <Field label={t("Quantity")}><input className="control" name="quantity" type="number" min={1} max={1000} value={line.quantity} onChange={(event) => change(line.key, { quantity: event.target.value })} required /></Field>
          <Field label={t("Unit price ({0})", currency)}><input className="control" name="unit_price_minor" type="number" min={0} step="0.01" value={line.price} onChange={(event) => change(line.key, { price: event.target.value })} required /></Field>
          <Field label="VAT (%)"><input className="control" name="tax_bps" type="number" min={0} max={100} step="0.01" value={line.tax} onChange={(event) => change(line.key, { tax: event.target.value })} required /></Field>
        </div>
      </div>)}
      <Button type="button" variant="outline" disabled={lines.length >= 30} onClick={() => setLines([...lines, blank(Math.max(...lines.map((line) => line.key)) + 1)])}><Plus />{t("Add item")}</Button>
    </div>
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label={t("Discount (%)")}><input className="control" name="discount_bps" type="number" min={0} max={100} step="0.01" defaultValue={(record?.discount_bps ?? 0) / 100} required /></Field>
      <Field label={t("Requested deposit ({0})", currency)}><input className="control" name="deposit_minor" type="number" min={0} step="0.01" defaultValue={(record?.deposit_minor ?? 0) / 100} required /></Field>
    </div>
    <Field label={t("Terms and conditions")}><textarea className="control min-h-24" name="terms" maxLength={8000} defaultValue={record?.terms ?? terms} /></Field>
  </RecordForm>
}
