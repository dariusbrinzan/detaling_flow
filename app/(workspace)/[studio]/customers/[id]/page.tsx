import Link from "next/link"
import { notFound } from "next/navigation"
import { Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Field, RecordForm } from "@/components/record-form"
import { Empty, Heading, Section } from "@/components/records"
import { identifier } from "@/lib/forms"
import { dateTime, money, statusLabel } from "@/lib/format"
import { requireStudio } from "@/lib/workspace"
import { archiveCustomer, saveCustomer } from "../../crm-actions"
import { CustomerForm } from "../../crm-forms"
import { eraseCustomer } from "../privacy-actions"
import { CustomerPortal } from "../customer-portal"
import { CustomerFiles } from "../../files"

export default async function Customer({ params }: { params: Promise<{ studio: string; id: string }> }) {
  const { studio: slug, id } = await params
  const { studio, db, role } = await requireStudio(slug)
  const base = `/${slug}/customers`
  const canEdit = role !== "detailer"
  if (id === "new") {
    if (!canEdit) notFound()
    return <><Heading title="New customer" back={{ href: base, label: "Customers" }} />
      <div className="panel max-w-2xl p-5"><CustomerForm action={saveCustomer.bind(null, slug, null)} /></div></>
  }
  if (!identifier.safeParse(id).success) notFound()

  const [customer, vehicles, appointments, orders] = await Promise.all([
    db.from("customers").select("full_name, email, phone, notes, archived_at, deletion_requested_at").eq("studio_id", studio.id).eq("id", id).maybeSingle(),
    db.from("vehicles").select("id, make, model, plate").eq("studio_id", studio.id).eq("customer_id", id).order("make"),
    db.from("appointments").select("id, starts_at, status").eq("studio_id", studio.id).eq("customer_id", id).order("starts_at", { ascending: false }).limit(50),
    db.from("work_orders").select("status, paid_minor, total_minor, quotes(currency)").eq("studio_id", studio.id).eq("customer_id", id),
  ])
  const error = customer.error || vehicles.error || appointments.error || orders.error
  if (error) throw new Error("Unable to load the customer profile", { cause: error })
  if (!customer.data) notFound()

  const payments = new Map<string, { paid: number; outstanding: number }>()
  for (const order of orders.data ?? []) {
    if (order.status === "cancelled") continue
    const quote = order.quotes as unknown as { currency: string } | null
    const currency = quote?.currency ?? studio.currency
    const totals = payments.get(currency) ?? { paid: 0, outstanding: 0 }
    totals.paid += order.paid_minor
    totals.outstanding += order.total_minor - order.paid_minor
    payments.set(currency, totals)
  }

  return <>
    <Heading title={customer.data.full_name} description={customer.data.archived_at ? "Archived customer" : undefined}
      back={{ href: base, label: "Customers" }}
      action={canEdit && !customer.data.archived_at && <Button asChild><Link href={`/${slug}/vehicles/new?customer=${id}`}><Plus />Register vehicle</Link></Button>} />
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <Section title="Customer details">
        {canEdit ? <CustomerForm record={customer.data} action={saveCustomer.bind(null, slug, id)} /> : <dl className="space-y-3 text-sm">
          <div><dt className="text-muted-foreground">Email</dt><dd>{customer.data.email ?? "—"}</dd></div>
          <div><dt className="text-muted-foreground">Phone</dt><dd>{customer.data.phone ?? "—"}</dd></div>
          <div><dt className="text-muted-foreground">Notes</dt><dd className="whitespace-pre-wrap">{customer.data.notes || "—"}</dd></div>
        </dl>}
        {canEdit && !customer.data.deletion_requested_at && <div className="mt-4"><RecordForm compact action={archiveCustomer.bind(null, slug, id, !customer.data.archived_at)}
          label={customer.data.archived_at ? "Restore customer" : "Archive customer"} /></div>}
      </Section>
      <div className="space-y-4">
        <Section title="Payments">
          {payments.size ? <dl className="space-y-3 text-sm">{Array.from(payments, ([currency, totals]) => <div key={currency} className="grid grid-cols-2 gap-3">
            <div><dt className="text-muted-foreground">Total spending</dt><dd className="text-lg font-semibold">{money(totals.paid, currency, studio.locale)}</dd></div>
            <div><dt className="text-muted-foreground">Outstanding</dt><dd className="text-lg font-semibold">{money(totals.outstanding, currency, studio.locale)}</dd></div>
          </div>)}</dl> : <Empty>No work order payments yet.</Empty>}
        </Section>
        <Section title="Vehicles">
          {vehicles.data?.length ? <ul className="space-y-2 text-sm">{vehicles.data.map((vehicle) => <li key={vehicle.id}>
            <Link className="text-primary hover:underline" href={`/${slug}/vehicles/${vehicle.id}`}>{vehicle.make} {vehicle.model}</Link>
            {vehicle.plate && <span className="ml-2 text-muted-foreground">{vehicle.plate}</span>}
          </li>)}</ul> : <Empty>No registered vehicles.</Empty>}
        </Section>
        <Section title="Appointment history">
          {appointments.data?.length ? <ul className="space-y-2 text-sm">{appointments.data.map((row) => <li key={row.id} className="flex justify-between gap-2">
            <Link className="hover:underline" href={`/${slug}/calendar/${row.id}`}>{dateTime(row.starts_at, studio.timezone, studio.locale)}</Link><span className="text-muted-foreground">{statusLabel(row.status)}</span>
          </li>)}</ul> : <Empty>No appointments yet.</Empty>}
        </Section>
      </div>
      {canEdit && !customer.data.archived_at && <CustomerPortal slug={slug} id={id} />}
      {(role === "owner" || role === "manager") && <Section title="Customer data">
        <a className="text-sm text-primary hover:underline" href={`${base}/${id}/export`}>Export customer data</a>
        <details className="mt-3 border-t border-border pt-3">
          <summary className="cursor-pointer text-sm font-medium">{customer.data.deletion_requested_at ? "Finish pending deletion" : "Delete customer data"}</summary>
          <div className="mt-3">
            <RecordForm action={eraseCustomer.bind(null, slug, id)} danger label="Delete customer permanently">
              <p className="text-sm text-muted-foreground">Deletes this customer’s vehicles, jobs, files, certificates and payment records in this studio.</p>
              <Field label="Type DELETE to confirm"><input className="control" name="confirm" pattern="DELETE" required /></Field>
            </RecordForm>
          </div>
        </details>
      </Section>}
      <Section title="Documents and photos"><CustomerFiles slug={slug} customer={id} /></Section>
    </div>
  </>
}
