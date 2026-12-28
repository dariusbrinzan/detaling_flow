"use client"

import { useTranslation } from "@/components/language"
import { useState } from "react"
import { Field, RecordForm } from "@/components/record-form"
import { warrantyTypes } from "@/lib/documents/warranty"
import type { FormState } from "@/lib/forms"

export function WarrantyForm({ action, customers, vehicles, staff, terms, today, vehicleId }: {
  action: (state: FormState, form: FormData) => Promise<FormState>
  customers: { id: string; full_name: string }[]
  vehicles: { id: string; customer_id: string; make: string; model: string; plate: string | null }[]
  staff: string[]
  terms: string
  today: string
  vehicleId?: string
}) {
  const t = useTranslation()
  const initial = vehicles.find((entry) => entry.id === vehicleId)
  const [customer, setCustomer] = useState(initial?.customer_id ?? "")
  const [vehicle, setVehicle] = useState(initial?.id ?? "")

  return <RecordForm action={action} label={t("Issue certificate")}>
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label={t("Customer")}><select name="customer_id" className="control" required value={customer} onChange={(event) => {
        setCustomer(event.target.value)
        setVehicle("")
      }}>
        <option value="" disabled>{t("Select customer")}</option>
        {customers.map((entry) => <option key={entry.id} value={entry.id}>{entry.full_name}</option>)}
      </select></Field>
      <Field label={t("Vehicle")}><select name="vehicle_id" className="control" required value={vehicle} onChange={(event) => setVehicle(event.target.value)}>
        <option value="" disabled>{t("Select vehicle")}</option>
        {vehicles.filter((entry) => entry.customer_id === customer).map((entry) => <option key={entry.id} value={entry.id}>{entry.make} {entry.model}{entry.plate && ` · ${entry.plate}`}</option>)}
      </select></Field>
      <Field label={t("Warranty type")}><select className="control" name="type">
        {Object.entries(warrantyTypes).map(([key, label]) => <option key={key} value={key}>{t(label)}</option>)}
      </select></Field>
      <Field label={t("Installer")}><input className="control" name="installer" list="studio-installers" maxLength={160} required />
        <datalist id="studio-installers">{[...new Set(staff)].map((name) => <option key={name} value={name} />)}</datalist>
      </Field>
      <Field label={t("Product manufacturer")}><input className="control" name="manufacturer" maxLength={160} required /></Field>
      <Field label={t("Product name")}><input className="control" name="product" maxLength={160} required /></Field>
      <Field label={t("Batch or serial number")}><input className="control" name="batch" maxLength={120} required /></Field>
      <Field label={t("Installation date")}><input className="control" name="installed_on" type="date" defaultValue={today} required /></Field>
      <Field label={t("Warranty term in months")}><input className="control" name="coverage_months" type="number" min={1} max={360} defaultValue={60} required /></Field>
      <Field label={t("Months to first maintenance")}><input className="control" name="maintenance_months" type="number" min={1} max={120} /></Field>
    </div>
    <Field label={t("Protected panels")}><textarea className="control min-h-16" name="panels" maxLength={2000} required /></Field>
    <Field label={t("Warranty terms")}><textarea className="control min-h-20" name="terms" maxLength={8000} defaultValue={terms} /></Field>
    <Field label={t("Maintenance requirements")}><textarea className="control min-h-20" name="maintenance_requirements" maxLength={8000} /></Field>
  </RecordForm>
}
