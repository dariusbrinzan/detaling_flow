import { getTranslation } from "@/lib/translate-server"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Download } from "lucide-react"
import { QuoteSummary } from "@/components/quote-summary"
import { Field, RecordForm } from "@/components/record-form"
import { Empty, Heading, Section } from "@/components/records"
import { Button } from "@/components/ui/button"
import { appointmentStatuses } from "@/lib/calendar"
import { paymentMethods } from "@/lib/documents/quote"
import { getQuote } from "@/lib/documents/quote-data"
import { dateTime, money, statusLabel } from "@/lib/format"
import { identifier } from "@/lib/forms"
import { requireStudio } from "@/lib/workspace"
import { assignLocation, recordPayment, updateOrder } from "../actions"

const nextStatus: Partial<Record<string, string>> = {
  confirmed: "in_progress", in_progress: "quality_inspection", quality_inspection: "ready_for_pickup", ready_for_pickup: "completed",
}

export default async function WorkOrder({ params }: { params: Promise<{ studio: string; id: string }> }) {
  const t = await getTranslation()
  const { studio: slug, id } = await params
  const { studio, db, role, userId } = await requireStudio(slug)
  if (!identifier.safeParse(id).success) notFound()

  const [record, staff, locations, payments] = await Promise.all([
    db.from("work_orders").select("*").eq("studio_id", studio.id).eq("id", id).maybeSingle(),
    db.from("memberships").select("user_id, display_name").eq("studio_id", studio.id).order("display_name"),
    db.from("locations").select("id, name").eq("studio_id", studio.id).order("name"),
    db.from("payments").select("id, amount_minor, method, paid_at").eq("studio_id", studio.id).eq("work_order_id", id).order("paid_at", { ascending: false }),
  ])
  const error = record.error || staff.error || locations.error || payments.error
  if (error) throw new Error("Unable to load the work order", { cause: error })
  const order = record.data
  if (!order) notFound()
  const { document } = await getQuote(slug, order.quote_id)
  const balance = order.total_minor - order.paid_minor
  const canEdit = role !== "detailer"
  const next = nextStatus[order.status]
  return <>
    <Heading title={t("Work order WO-{0}", order.number)} description={t(statusLabel(order.status))}
      back={{ href: `/${slug}/work-orders`, label: "Work orders" }}
      action={<Button asChild variant="outline"><a href={`/${slug}/work-orders/${id}/pdf`}><Download />{t("Download PDF")}</a></Button>} />
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
      <div className="space-y-4">
        <Section title={t("Job details")}>
          <QuoteSummary doc={document} />
          <Link className="mt-4 inline-block text-sm text-primary hover:underline" href={`/${slug}/quotes/${order.quote_id}`}>{t("Open quotation Q-")}{document.number}</Link>
        </Section>
      </div>
      <div className="space-y-4">
        <Section title={t("Assignment and status")}>
          {canEdit ? <RecordForm action={updateOrder.bind(null, slug, id)} label={t("Update work order")}>
            <Field label={t("Employee")}><select name="employee" className="control" defaultValue={order.employee_id ?? ""}>
              <option value="">{t("Unassigned")}</option>
              {staff.data?.map((employee) => <option key={employee.user_id} value={employee.user_id}>{employee.display_name}</option>)}
            </select></Field>
            <Field label={t("Status")}><select name="status" className="control" defaultValue={order.status}>
              {appointmentStatuses.map((state) => <option key={state} value={state}>{t(statusLabel(state))}</option>)}
            </select></Field>
          </RecordForm> : <div className="space-y-3 text-sm">
            <p>{staff.data?.find((employee) => employee.user_id === order.employee_id)?.display_name ?? t("Unassigned")}</p>
            {next && order.employee_id === userId && <RecordForm compact action={updateOrder.bind(null, slug, id)} label={t("Mark {0}", t(statusLabel(next)).toLowerCase())}>
              <input type="hidden" name="status" value={next} /><input type="hidden" name="employee" value="" />
            </RecordForm>}
          </div>}
        </Section>
        {!!locations.data?.length && <Section title={t("Location")}>
          {canEdit ? <RecordForm compact action={assignLocation.bind(null, slug, id)} label={t("Assign location")}>
            <Field label={t("Job location")}><select className="control" name="location" defaultValue={order.location_id ?? ""}>
              <option value="">{t("Unassigned")}</option>{locations.data.map((entry) => <option value={entry.id} key={entry.id}>{entry.name}</option>)}
            </select></Field>
          </RecordForm> : <p className="text-sm">{locations.data.find((entry) => entry.id === order.location_id)?.name ?? t("Unassigned")}</p>}
        </Section>}
        <Section title={t("Payments")}>
          <p className="mb-3 text-sm font-medium">{balance === 0 ? t("Paid") : order.paid_minor > 0 ? t("Partially paid") : t("Unpaid")}</p>
          <dl className="mb-3 grid grid-cols-2 gap-2 text-sm"><dt>{t("Paid")}</dt><dd className="text-right">{money(order.paid_minor, document.currency)}</dd>
            <dt>{t("Outstanding")}</dt><dd className="text-right">{money(balance, document.currency)}</dd></dl>
          {payments.data?.length ? <ul className="mb-3 divide-y divide-border text-sm">{payments.data.map((payment) => <li key={payment.id} className="py-2">
            {money(payment.amount_minor, document.currency)} · {t(statusLabel(payment.method))}
            <p className="text-xs text-muted-foreground">{dateTime(payment.paid_at, studio.timezone, studio.locale)}</p>
          </li>)}</ul> : <Empty>{t("No payments recorded yet.")}</Empty>}
          {canEdit && balance > 0 && order.status !== "cancelled" && <RecordForm action={recordPayment.bind(null, slug, id, crypto.randomUUID())} label={t("Record payment")}>
            <Field label={t("Amount ({0})", document.currency)}><input name="amount" className="control" type="number" min="0.01" max={balance / 100} step="0.01" required /></Field>
            <Field label={t("Method")}><select name="method" className="control">
              {paymentMethods.map((method) => <option key={method} value={method}>{t(statusLabel(method))}</option>)}
            </select></Field>
          </RecordForm>}
        </Section>
      </div>
    </div>
  </>
}
