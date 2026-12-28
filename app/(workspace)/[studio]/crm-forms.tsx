import { Field, RecordForm } from "@/components/record-form"
import type { FormState } from "@/lib/forms"

type Action = (state: FormState, form: FormData) => Promise<FormState>

export function CustomerForm({ action, record }: {
  action: Action
  record?: { full_name: string; email: string | null; phone: string | null; notes: string }
}) {
  return <RecordForm action={action} label={record ? "Save customer" : "Create customer"}>
    <Field label="Full name"><input className="control" name="full_name" defaultValue={record?.full_name} maxLength={160} required /></Field>
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Email"><input className="control" name="email" type="email" defaultValue={record?.email ?? ""} maxLength={254} /></Field>
      <Field label="Phone"><input className="control" name="phone" type="tel" defaultValue={record?.phone ?? ""} maxLength={40} /></Field>
    </div>
    <Field label="Notes"><textarea className="control min-h-24" name="notes" defaultValue={record?.notes} maxLength={8000} /></Field>
  </RecordForm>
}

export function VehicleForm({ action, record, customers, customerId }: {
  action: Action
  record?: { customer_id: string; make: string; model: string; model_year: number | null; plate: string | null; vin: string | null; mileage: number | null; color: string | null; maintenance_on: string | null }
  customers?: { id: string; full_name: string }[]
  customerId?: string
}) {
  return <RecordForm action={action} label={record ? "Save vehicle" : "Register vehicle"}>
    {record ? <input type="hidden" name="customer_id" value={record.customer_id} /> : <Field label="Customer">
      <select className="control" name="customer_id" defaultValue={customerId ?? ""} required>
        <option value="" disabled>Select customer</option>
        {customers?.map((customer) => <option key={customer.id} value={customer.id}>{customer.full_name}</option>)}
      </select>
    </Field>}
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Manufacturer"><input className="control" name="make" defaultValue={record?.make} maxLength={90} required /></Field>
      <Field label="Model"><input className="control" name="model" defaultValue={record?.model} maxLength={90} required /></Field>
      <Field label="Manufacturing year"><input className="control" name="model_year" type="number" min={1886} max={2200} defaultValue={record?.model_year ?? ""} /></Field>
      <Field label="Registration number"><input className="control" name="plate" maxLength={30} defaultValue={record?.plate ?? ""} /></Field>
      <Field label="VIN"><input className="control" name="vin" maxLength={17} defaultValue={record?.vin ?? ""} /></Field>
      <Field label="Mileage"><input className="control" name="mileage" type="number" min={0} defaultValue={record?.mileage ?? ""} /></Field>
      <Field label="Exterior color"><input className="control" name="color" maxLength={60} defaultValue={record?.color ?? ""} /></Field>
      <Field label="Next maintenance"><input className="control" name="maintenance_on" type="date" defaultValue={record?.maintenance_on ?? ""} /></Field>
    </div>
  </RecordForm>
}

export function ServiceForm({ action, currency, vat, options, components, record }: {
  action: Action
  currency: string
  vat: number
  options: { id: string; name: string }[]
  components: string[]
  record?: { name: string; description: string; is_package: boolean; price_minor: number; materials_minor: number; tax_bps: number; duration_minutes: number }
}) {
  return <RecordForm action={action} label={record ? "Save service" : "Create service"}>
    <Field label="Catalog type"><select className="control" name="kind" defaultValue={record?.is_package ? "package" : "service"}>
      <option value="service">Individual service</option><option value="package">Pricing package</option>
    </select></Field>
    <Field label="Service name"><input className="control" name="name" defaultValue={record?.name} maxLength={120} required /></Field>
    {!!options.length && <fieldset className="space-y-2 rounded-lg border border-border p-3">
      <legend className="px-1 text-sm font-medium">Included services for a package</legend>
      <div className="grid max-h-48 gap-2 overflow-auto sm:grid-cols-2">{options.map((entry) => <label key={entry.id} className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="components" value={entry.id} defaultChecked={components.includes(entry.id)} />{entry.name}
      </label>)}</div>
    </fieldset>}
    <Field label="Description"><textarea className="control min-h-20" name="description" defaultValue={record?.description} maxLength={8000} /></Field>
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label={`Price before tax (${currency})`}><input className="control" name="price_minor" type="number" min={0} step="0.01" defaultValue={record ? record.price_minor / 100 : ""} required /></Field>
      <Field label={`Material cost (${currency})`}><input className="control" name="materials_minor" type="number" min={0} step="0.01" defaultValue={(record?.materials_minor ?? 0) / 100} required /></Field>
      <Field label="Duration in minutes"><input className="control" name="duration_minutes" type="number" min={1} max={10080} defaultValue={record?.duration_minutes ?? 60} required /></Field>
      <Field label="Tax rate (%)"><input className="control" name="tax_bps" type="number" min={0} max={100} step="0.01" defaultValue={(record?.tax_bps ?? vat) / 100} required /></Field>
    </div>
  </RecordForm>
}
