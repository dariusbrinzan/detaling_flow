"use client"

import { useTranslation } from "@/components/language"
import { useState } from "react"
import { Field, RecordForm } from "@/components/record-form"
import { appointmentStatuses, type AppointmentStatus } from "@/lib/calendar"
import { statusLabel } from "@/lib/format"
import type { FormState } from "@/lib/forms"

export type AppointmentFormData = {
  customer_id: string; vehicle_id: string; employee_id: string | null; location_id: string | null; date: string; time: string
  duration: number; status: AppointmentStatus; price_minor: number; notes: string; services: string[]
}

export function AppointmentForm({ action, customers, vehicles, staff, locations, services, currency, record, initialDate }: {
  action: (state: FormState, form: FormData) => Promise<FormState>
  customers: { id: string; full_name: string }[]
  vehicles: { id: string; customer_id: string; make: string; model: string; plate: string | null }[]
  locations: { id: string; name: string }[]
  staff: { user_id: string; display_name: string }[]
  services: { id: string; name: string; duration_minutes: number; price_minor: number }[]
  currency: string
  record?: AppointmentFormData
  initialDate: string
}) {
  const t = useTranslation()
  const [customer, setCustomer] = useState(record?.customer_id ?? "")
  const [vehicle, setVehicle] = useState(record?.vehicle_id ?? "")
  const [selected, setSelected] = useState(record?.services ?? [])
  const [duration, setDuration] = useState(String(record?.duration ?? 60))
  const [price, setPrice] = useState(String((record?.price_minor ?? 0) / 100))

  function useServiceEstimates() {
    const chosen = services.filter((service) => selected.includes(service.id))
    setDuration(String(chosen.reduce((total, service) => total + service.duration_minutes, 0)))
    setPrice(String(chosen.reduce((total, service) => total + service.price_minor, 0) / 100))
  }

  return <RecordForm action={action} label={record ? t("Save appointment") : t("Create appointment")}>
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
      <Field label={t("Start date")}><input className="control" name="date" type="date" defaultValue={record?.date ?? initialDate} required /></Field>
      <Field label={t("Start time")}><input className="control" name="time" type="time" defaultValue={record?.time ?? "09:00"} required /></Field>
      <Field label={t("Assigned employee")}><select className="control" name="employee_id" defaultValue={record?.employee_id ?? ""}>
        <option value="">{t("Unassigned")}</option>{staff.map((employee) => <option key={employee.user_id} value={employee.user_id}>{employee.display_name}</option>)}
      </select></Field>
      {locations.length ? <Field label={t("Location")}><select className="control" name="location_id" defaultValue={record?.location_id ?? ""}>
        <option value="">{t("Unassigned")}</option>{locations.map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}
      </select></Field> : <input name="location_id" type="hidden" value="" />}
      <Field label={t("Status")}><select className="control" name="status" defaultValue={record?.status ?? "pending"}>
        {appointmentStatuses.map((status) => <option key={status} value={status}>{t(statusLabel(status))}</option>)}
      </select></Field>
      <Field label={t("Duration in minutes")}><input className="control" name="duration" type="number" min={1} max={10080} value={duration} onChange={(event) => setDuration(event.target.value)} required /></Field>
      <Field label={t("Price ({0})", currency)}><input className="control" name="price_minor" type="number" min={0} step="0.01" value={price} onChange={(event) => setPrice(event.target.value)} required /></Field>
    </div>
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">{t("Services")}</legend>
      <div className="grid max-h-56 gap-2 overflow-y-auto rounded-lg border border-border p-3 sm:grid-cols-2">
        {services.map((service) => <label key={service.id} className="flex items-center gap-2 text-sm">
          <input name="services" type="checkbox" value={service.id} checked={selected.includes(service.id)} onChange={(event) => setSelected(
            event.target.checked ? [...selected, service.id] : selected.filter((item) => item !== service.id),
          )} />
          {service.name}
        </label>)}
      </div>
      <button type="button" className="text-sm text-primary hover:underline disabled:opacity-50" onClick={useServiceEstimates} disabled={!selected.length}>{t("Use catalog duration and prices")}</button>
    </fieldset>
    <Field label={t("Appointment notes")}><textarea className="control min-h-24" name="notes" defaultValue={record?.notes} maxLength={8000} /></Field>
  </RecordForm>
}
