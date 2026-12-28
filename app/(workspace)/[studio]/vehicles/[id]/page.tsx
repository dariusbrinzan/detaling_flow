import { getTranslation } from "@/lib/translate-server"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Empty, Heading, Section } from "@/components/records"
import { warrantyTypes } from "@/lib/documents/warranty"
import { requireStudio } from "@/lib/workspace"
import { identifier } from "@/lib/forms"
import { dateTime, statusLabel } from "@/lib/format"
import { VehicleForm } from "../../crm-forms"
import { saveVehicle } from "../../crm-actions"
import { CustomerFiles } from "../../files"

export default async function Vehicle({ params, searchParams }: {
  params: Promise<{ studio: string; id: string }>
  searchParams: Promise<{ customer?: string }>
}) {
  const t = await getTranslation()
  const { studio: slug, id } = await params
  const { studio, db, role } = await requireStudio(slug)
  const base = `/${slug}/vehicles`
  const canEdit = role !== "detailer"
  const back = { href: base, label: "Vehicles" }

  if (id === "new") {
    if (!canEdit) notFound()
    const { customer } = await searchParams
    const { data, error } = await db.from("customers").select("id, full_name")
      .eq("studio_id", studio.id).is("archived_at", null).order("full_name")
    if (error) throw new Error("Unable to load customers", { cause: error })
    return <><Heading title={t("Register vehicle")} back={back} />
      <div className="panel max-w-2xl p-5">{data.length ?
        <VehicleForm action={saveVehicle.bind(null, slug, null)} customers={data} customerId={customer} /> :
        <Link className="text-sm text-primary hover:underline" href={`/${slug}/customers/new`}>{t("Create a customer first")}</Link>
      }</div></>
  }
  if (!identifier.safeParse(id).success) notFound()

  const [record, orders, warranties, inspections] = await Promise.all([
    db.from("vehicles").select("*, customers(full_name)").eq("studio_id", studio.id).eq("id", id).maybeSingle(),
    db.from("work_orders").select("id, number, status, completed_at, quotes(quote_items(description))").eq("studio_id", studio.id)
      .eq("vehicle_id", id).order("created_at", { ascending: false }).limit(50),
    db.from("warranties").select("id, number, type, manufacturer, product, installed_on, expires_on, maintenance_on, revoked_at")
      .eq("studio_id", studio.id).eq("vehicle_id", id).order("installed_on", { ascending: false }),
    db.from("inspections").select("id, stage, created_at").eq("studio_id", studio.id).eq("vehicle_id", id).order("created_at", { ascending: false }).limit(50),
  ])
  const error = record.error || orders.error || warranties.error || inspections.error
  if (error) throw new Error("Unable to load the vehicle profile", { cause: error })
  if (!record.data) notFound()

  const vehicle = record.data
  const owner = vehicle.customers as { full_name: string } | null
  return <>
    <Heading title={`${vehicle.make} ${vehicle.model}`} description={[vehicle.model_year, vehicle.plate].filter(Boolean).join(" · ")} back={back}
      action={<Link className="text-sm text-primary hover:underline" href={`/${slug}/customers/${vehicle.customer_id}`}>{owner?.full_name ?? t("Customer profile")}</Link>} />
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <Section title={t("Vehicle details")}>{canEdit ? <VehicleForm record={vehicle} action={saveVehicle.bind(null, slug, id)} /> :
        <dl className="grid grid-cols-2 gap-4 text-sm">
          {Object.entries({ Manufacturer: vehicle.make, Model: vehicle.model, Year: vehicle.model_year, Registration: vehicle.plate,
            VIN: vehicle.vin, Mileage: vehicle.mileage, Color: vehicle.color, "Next maintenance": vehicle.maintenance_on })
            .map(([label, value]) => <div key={label}><dt className="text-muted-foreground">{t(label)}</dt><dd>{value ?? "—"}</dd></div>)}
        </dl>}</Section>
      <div className="space-y-4">
        <Section title={t("Service history")}>
          {orders.data?.length ? <ul className="divide-y divide-border text-sm">{orders.data.map((order) => {
            const quote = order.quotes as unknown as { quote_items: { description: string }[] } | null
            return <li key={order.number} className="space-y-1 py-2">
              <Link className="font-medium text-primary hover:underline" href={`/${slug}/work-orders/${order.id}`}>WO-{order.number}</Link><span className="ml-2 text-muted-foreground">{t(statusLabel(order.status))}</span>
              <p>{quote?.quote_items.map((item) => item.description).join(", ")}</p>
              {order.completed_at && <time className="text-muted-foreground" dateTime={order.completed_at}>{dateTime(order.completed_at, studio.timezone, studio.locale)}</time>}
            </li>
          })}</ul> : <Empty>{t("No work orders yet.")}</Empty>}
        </Section>
        <Section title={t("Installed products and warranties")}>
          {warranties.data?.length ? <ul className="divide-y divide-border text-sm">{warranties.data.map((warranty) => <li key={warranty.number} className="py-2">
            <Link className="font-medium text-primary hover:underline" href={`/${slug}/warranties/${warranty.id}`}>{warranty.manufacturer} {warranty.product}</Link>
            <p className="text-muted-foreground">{t(warrantyTypes[warranty.type as keyof typeof warrantyTypes] ?? warranty.type.toUpperCase())}{" "}{t("· Installed")}{" "}{warranty.installed_on} · {warranty.revoked_at ? t("Revoked") : t("Expires {0}", warranty.expires_on)}</p>
            {warranty.maintenance_on && <p>{t("Maintenance")}{" "}{warranty.maintenance_on}</p>}
          </li>)}</ul> : <Empty>{t("No recorded installations.")}</Empty>}
          {canEdit && <Link className="mt-3 inline-block text-sm text-primary hover:underline" href={`/${slug}/warranties/new?vehicle=${id}`}>{t("Issue warranty")}</Link>}
        </Section>
      </div>
      <Section title={t("Vehicle inspections")}>
        {inspections.data?.length ? <ul className="mb-3 space-y-2 text-sm">{inspections.data.map((entry) => <li key={entry.id}>
          <Link className="text-primary hover:underline" href={`/${slug}/inspections/${entry.id}`}>{t(statusLabel(entry.stage))} · {dateTime(entry.created_at, studio.timezone, studio.locale)}</Link>
        </li>)}</ul> : <Empty>{t("No vehicle inspections yet.")}</Empty>}
        <Link className="text-sm text-primary hover:underline" href={`/${slug}/inspections/new?vehicle=${id}`}>{t("New inspection")}</Link>
      </Section>
      <Section title={t("Wrap simulator")}>
        <Link className="text-sm text-primary hover:underline" href={`/${slug}/simulator?vehicle=${id}`}>{t("Preview wrap and chrome delete")}</Link>
      </Section>
      <Section title={t("Vehicle photos")}><CustomerFiles slug={slug} customer={vehicle.customer_id} vehicle={id} /></Section>
    </div>
  </>
}
