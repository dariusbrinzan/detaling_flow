import { getTranslation } from "@/lib/translate-server"
import Link from "next/link"
import { notFound } from "next/navigation"
import { z } from "zod"
import { Heading } from "@/components/records"
import { RecordForm } from "@/components/record-form"
import { localDateTime } from "@/lib/calendar"
import { dateTime, money, statusLabel } from "@/lib/format"
import { identifier } from "@/lib/forms"
import { requireStudio } from "@/lib/workspace"
import { advanceAppointment, saveAppointment } from "../actions"
import { AppointmentForm, type AppointmentFormData } from "../appointment-form"

const progression: Partial<Record<string, string>> = {
  confirmed: "in_progress", in_progress: "quality_inspection", quality_inspection: "ready_for_pickup", ready_for_pickup: "completed",
}

export default async function Appointment({ params, searchParams }: {
  params: Promise<{ studio: string; id: string }>
  searchParams: Promise<{ date?: string }>
}) {
  const t = await getTranslation()
  const { studio: slug, id } = await params
  const { studio, db, userId, role } = await requireStudio(slug)
  const isNew = id === "new"
  if ((!isNew && !identifier.safeParse(id).success) || (isNew && role === "detailer")) notFound()

  const current = isNew ? null : await db.from("appointments")
    .select("*, appointment_services(service_id), vehicles(make, model, customers(full_name))")
    .eq("studio_id", studio.id).eq("id", id).maybeSingle()
  if (current?.error) throw new Error("Unable to load appointment", { cause: current.error })
  if (!isNew && !current?.data) notFound()
  const existing = current?.data
  const back = { href: `/${slug}/calendar`, label: "Calendar" }
  const vehicle = existing?.vehicles as { make: string; model: string; customers: { full_name: string } | null } | null | undefined
  const customer = vehicle?.customers

  if (role === "detailer" && existing) {
    const next = progression[existing.status]
    return <><Heading title={customer?.full_name ?? t("Appointment")} description={t(statusLabel(existing.status))} back={back} />
      <div className="panel max-w-2xl space-y-4 p-5 text-sm">
        <Link href={`/${slug}/vehicles/${existing.vehicle_id}`} className="text-primary hover:underline">{vehicle?.make} {vehicle?.model}</Link>
        <p>{dateTime(existing.starts_at, studio.timezone, studio.locale)} – {dateTime(existing.ends_at, studio.timezone, studio.locale)}</p>
        <p>{money(existing.price_minor, studio.currency, studio.locale)}</p>
        <p className="whitespace-pre-wrap">{existing.notes}</p>
        {next && existing.employee_id === userId && <RecordForm compact action={advanceAppointment.bind(null, slug, id, next)} label={t("Mark {0}", t(statusLabel(next)).toLowerCase())} />}
      </div></>
  }

  const [customers, vehicles, staff, locations, services] = await Promise.all([
    db.from("customers").select("id, full_name, archived_at").eq("studio_id", studio.id).order("full_name"),
    db.from("vehicles").select("id, customer_id, make, model, plate").eq("studio_id", studio.id).order("make").order("model"),
    db.from("memberships").select("user_id, display_name").eq("studio_id", studio.id).order("display_name"),
    db.from("locations").select("id, name").eq("studio_id", studio.id).order("name"),
    db.from("services").select("id, name, duration_minutes, price_minor, archived_at").eq("studio_id", studio.id).order("name"),
  ])
  const error = customers.error || vehicles.error || staff.error || locations.error || services.error
  if (error) throw new Error("Unable to load scheduling options", { cause: error })

  const selected: string[] = existing?.appointment_services.map(({ service_id }: { service_id: string }) => service_id) ?? []
  const activeServices = (services.data ?? []).filter((service) => !service.archived_at || selected.includes(service.id))
  const activeCustomers = (customers.data ?? []).filter((entry) => !entry.archived_at || entry.id === existing?.customer_id)
  const start = localDateTime(existing ? new Date(existing.starts_at) : new Date(), studio.timezone)
  const requestedDate = z.iso.date().safeParse((await searchParams).date)
  const record: AppointmentFormData | undefined = existing ? {
    customer_id: existing.customer_id, vehicle_id: existing.vehicle_id, employee_id: existing.employee_id, location_id: existing.location_id,
    date: start.slice(0, 10), time: start.slice(11), status: existing.status, price_minor: existing.price_minor,
    duration: Math.round((Date.parse(existing.ends_at) - Date.parse(existing.starts_at)) / 60000),
    notes: existing.notes, services: selected,
  } : undefined

  return <><Heading title={isNew ? t("New appointment") : customer?.full_name ?? t("Appointment")} description={studio.timezone} back={back} />
    <div className="panel max-w-3xl p-5">
      {!activeCustomers.length || !vehicles.data?.length ?
        <Link className="text-sm text-primary hover:underline" href={`/${slug}/vehicles/new`}>{t("Register a vehicle for an active customer first")}</Link>
        : !activeServices.length ?
          <Link className="text-sm text-primary hover:underline" href={`/${slug}/services/new`}>{t("Create a service first")}</Link>
          : <AppointmentForm action={saveAppointment.bind(null, slug, isNew ? null : id)} customers={activeCustomers}
            vehicles={vehicles.data} staff={staff.data ?? []} locations={locations.data ?? []} services={activeServices} currency={studio.currency}
            record={record} initialDate={requestedDate.success ? requestedDate.data : start.slice(0, 10)} />}
    </div></>
}
