import { getTranslation } from "@/lib/translate-server"
import { Field, RecordForm } from "@/components/record-form"
import type { FormState } from "@/lib/forms"

type Action = (state: FormState, form: FormData) => Promise<FormState>

export async function CustomerForm({ action, record }: {
  action: Action
  record?: { full_name: string; email: string | null; phone: string | null; notes: string }
}) {
  const t = await getTranslation()
  return <RecordForm action={action} label={record ? t("Save customer") : t("Create customer")}>
    <Field label={t("Full name")}><input className="control" name="full_name" defaultValue={record?.full_name} maxLength={160} required /></Field>
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label={t("Email")}><input className="control" name="email" type="email" defaultValue={record?.email ?? ""} maxLength={254} /></Field>
      <Field label={t("Phone")}><input className="control" name="phone" type="tel" defaultValue={record?.phone ?? ""} maxLength={40} /></Field>
    </div>
    <Field label={t("Notes")}><textarea className="control min-h-24" name="notes" defaultValue={record?.notes} maxLength={8000} /></Field>
  </RecordForm>
}

export async function VehicleForm({ action, record, customers, customerId }: {
  action: Action
  record?: { customer_id: string; make: string; model: string; model_year: number | null; plate: string | null; vin: string | null; mileage: number | null; color: string | null; maintenance_on: string | null }
  customers?: { id: string; full_name: string }[]
  customerId?: string
}) {
  const t = await getTranslation()
  return <RecordForm action={action} label={record ? t("Save vehicle") : t("Register vehicle")}>
    {record ? <input type="hidden" name="customer_id" value={record.customer_id} /> : <Field label={t("Customer")}>
      <select className="control" name="customer_id" defaultValue={customerId ?? ""} required>
        <option value="" disabled>{t("Select customer")}</option>
        {customers?.map((customer) => <option key={customer.id} value={customer.id}>{customer.full_name}</option>)}
      </select>
    </Field>}
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label={t("Manufacturer")}><input className="control" name="make" defaultValue={record?.make} maxLength={90} required /></Field>
      <Field label="Model"><input className="control" name="model" defaultValue={record?.model} maxLength={90} required /></Field>
      <Field label={t("Manufacturing year")}><input className="control" name="model_year" type="number" min={1886} max={2200} defaultValue={record?.model_year ?? ""} /></Field>
      <Field label={t("Registration number")}><input className="control" name="plate" maxLength={30} defaultValue={record?.plate ?? ""} /></Field>
      <Field label="VIN"><input className="control" name="vin" maxLength={17} defaultValue={record?.vin ?? ""} /></Field>
      <Field label={t("Mileage")}><input className="control" name="mileage" type="number" min={0} defaultValue={record?.mileage ?? ""} /></Field>
      <Field label={t("Exterior color")}><input className="control" name="color" maxLength={60} defaultValue={record?.color ?? ""} /></Field>
      <Field label={t("Next maintenance")}><input className="control" name="maintenance_on" type="date" defaultValue={record?.maintenance_on ?? ""} /></Field>
    </div>
  </RecordForm>
}

export async function ServiceForm({ action, currency, vat, options, components, record }: {
  action: Action
  currency: string
  vat: number
  options: { id: string; name: string }[]
  components: string[]
  record?: { name: string; description: string; is_package: boolean; price_minor: number; materials_minor: number; tax_bps: number; duration_minutes: number }
}) {
  const t = await getTranslation()
  return <RecordForm action={action} label={record ? t("Save service") : t("Create service")}>
    <Field label={t("Catalog type")}><select className="control" name="kind" defaultValue={record?.is_package ? "package" : "service"}>
      <option value="service">{t("Individual service")}</option><option value="package">{t("Pricing package")}</option>
    </select></Field>
    <Field label={t("Service name")}><input className="control" name="name" defaultValue={record?.name} maxLength={120} required /></Field>
    {!!options.length && <fieldset className="space-y-2 rounded-lg border border-border p-3">
      <legend className="px-1 text-sm font-medium">{t("Included services for a package")}</legend>
      <div className="grid max-h-48 gap-2 overflow-auto sm:grid-cols-2">{options.map((entry) => <label key={entry.id} className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="components" value={entry.id} defaultChecked={components.includes(entry.id)} />{entry.name}
      </label>)}</div>
    </fieldset>}
    <Field label={t("Description")}><textarea className="control min-h-20" name="description" defaultValue={record?.description} maxLength={8000} /></Field>
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label={t("Price before tax ({0})", currency)}><input className="control" name="price_minor" type="number" min={0} step="0.01" defaultValue={record ? record.price_minor / 100 : ""} required /></Field>
      <Field label={t("Material cost ({0})", currency)}><input className="control" name="materials_minor" type="number" min={0} step="0.01" defaultValue={(record?.materials_minor ?? 0) / 100} required /></Field>
      <Field label={t("Duration in minutes")}><input className="control" name="duration_minutes" type="number" min={1} max={10080} defaultValue={record?.duration_minutes ?? 60} required /></Field>
      <Field label={t("Tax rate (%)")}><input className="control" name="tax_bps" type="number" min={0} max={100} step="0.01" defaultValue={(record?.tax_bps ?? vat) / 100} required /></Field>
    </div>
  </RecordForm>
}
