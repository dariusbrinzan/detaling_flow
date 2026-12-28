import Link from "next/link"
import { getTranslation } from "@/lib/translate-server"
import { notFound } from "next/navigation"
import type { Metadata } from "next"
import { Empty } from "@/components/records"
import { Field, RecordForm } from "@/components/record-form"
import { localDateTime } from "@/lib/calendar"
import { publicClient } from "@/lib/documents/quote-data"
import { money } from "@/lib/format"
import type { WeeklySchedule } from "@/lib/settings"
import { submitBooking } from "./actions"

export const metadata: Metadata = { title: "Request an appointment" }

export default async function Book({ params }: { params: Promise<{ slug: string }> }) {
  const t = await getTranslation()
  const { slug } = await params
  const { data, error } = await publicClient().rpc("get_public_booking", { studio_slug: slug })
  if (error) throw new Error("Unable to load public booking", { cause: error })
  if (!data) notFound()
  const services = data.services as { id: string; name: string; price_minor: number; duration_minutes: number }[]
  const today = localDateTime(new Date(), data.timezone).slice(0, 10)
  const hours = Object.entries(data.opening_hours as WeeklySchedule)
  return <main className="mx-auto max-w-3xl px-4 py-8 sm:py-12">
    <p className="flex items-center gap-2 text-sm font-semibold">
      <span className="size-2.5 rounded-full" aria-hidden style={{ backgroundColor: data.color }} />{data.name}
    </p>
    <h1 className="mt-2 text-3xl font-semibold tracking-tight">{data.headline || t("Request an appointment")}</h1>
    <p className="mb-5 mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{data.description || t("Tell the studio which service you need and when you would like to visit.")}</p>
    <Link href="/simulator" className="mb-4 inline-block text-sm text-primary hover:underline">{t("Try the wrap simulator")}</Link>
    <div className="panel p-5 sm:p-6">
      {services.length ? <RecordForm action={submitBooking.bind(null, slug)} label={t("Request appointment")}>
        <div className="hidden" aria-hidden><input name="website" tabIndex={-1} autoComplete="off" /></div>
        <Field label={t("Service")}><select className="control" name="service_id" required defaultValue="">
          <option value="" disabled>{t("Choose service")}</option>
          {services.map((entry) => <option key={entry.id} value={entry.id}>{entry.name} · {money(entry.price_minor, data.currency, data.locale)}{" "}{t("before tax")}</option>)}
        </select></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("Full name")}><input className="control" name="full_name" autoComplete="name" maxLength={160} required /></Field>
          <Field label={t("Email")}><input className="control" name="email" type="email" autoComplete="email" maxLength={254} required /></Field>
          <Field label={t("Phone")}><input className="control" name="phone" type="tel" autoComplete="tel" maxLength={40} required /></Field>
          <Field label={t("Vehicle registration")}><input className="control" name="plate" maxLength={30} /></Field>
          <Field label={t("Vehicle manufacturer")}><input className="control" name="make" maxLength={90} required /></Field>
          <Field label={t("Vehicle model")}><input className="control" name="model" maxLength={90} required /></Field>
          <Field label={t("Preferred date")}><input className="control" name="date" type="date" min={today} required /></Field>
          <Field label={t("Preferred time")}><input className="control" name="time" type="time" required /></Field>
        </div>
        <p className="text-xs text-muted-foreground">{t("Times use")}{" "}{data.timezone}.</p>
        <Field label={t("Notes")}><textarea className="control" name="notes" maxLength={8000} /></Field>
      </RecordForm> : <Empty>{t("The studio has no services available for online booking.")}</Empty>}
    </div>
    {!!hours.length && <section className="mt-5 text-sm">
      <h2 className="font-semibold">{t("Opening hours")}</h2>
      <ul className="mt-2 space-y-1 text-muted-foreground">{hours.map(([day, entry]) => <li key={day}>{t(day)} · {entry.open}–{entry.close}</li>)}</ul>
    </section>}
  </main>
}
