import Link from "next/link"
import { notFound } from "next/navigation"
import { Heading, Section } from "@/components/records"
import { Field, RecordForm } from "@/components/record-form"
import { ScheduleFields } from "@/components/schedule-fields"
import { currencies, notificationEvents } from "@/lib/settings"
import { requireStudio } from "@/lib/workspace"
import { saveSettings, uploadLogo } from "./actions"

export default async function StudioSettings({ params }: { params: Promise<{ studio: string }> }) {
  const { studio: slug } = await params
  const { db, role, studio } = await requireStudio(slug)
  if (role !== "owner" && role !== "manager") notFound()
  const { data: settings, error } = await db.from("studios").select("*").eq("id", studio.id).single()
  if (error) throw new Error("Unable to load studio settings", { cause: error })
  const logo = settings.logo_path ? await db.storage.from("studio-branding").createSignedUrl(settings.logo_path, 120) : null

  return <>
    <Heading title="Business settings" description="Studio information, branding, opening hours and communication preferences." action={<Link className="text-sm text-primary hover:underline" href={`/${slug}/settings/locations`}>Business locations</Link>} />
    <div className="max-w-3xl space-y-4">
      <Section title="Studio logo">
        {logo?.data && <a className="mb-3 block text-sm text-primary hover:underline" href={logo.data.signedUrl} target="_blank" rel="noreferrer">View current logo</a>}
        <RecordForm action={uploadLogo.bind(null, slug)} label="Upload logo">
          <Field label="Logo file"><input className="control" type="file" name="logo" accept="image/png,image/jpeg,image/webp" required /></Field>
        </RecordForm>
      </Section>
      <div className="panel p-4 sm:p-5"><RecordForm action={saveSettings.bind(null, slug)}>
        <h2 className="font-semibold">Business details</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Studio name"><input className="control" name="name" defaultValue={settings.name} maxLength={120} required /></Field>
          <Field label="Business email"><input className="control" name="email" type="email" defaultValue={settings.email ?? ""} maxLength={254} /></Field>
          <Field label="Business phone"><input className="control" name="phone" type="tel" defaultValue={settings.phone ?? ""} maxLength={40} /></Field>
          <Field label="Address"><input className="control" name="address" defaultValue={settings.address ?? ""} maxLength={300} /></Field>
          <Field label="Currency"><select className="control" name="currency" defaultValue={settings.currency}>{currencies.map((currency) => <option key={currency}>{currency}</option>)}</select></Field>
          <Field label="Default VAT (%)"><input className="control" type="number" name="vat_bps" min={0} max={100} step="0.01" defaultValue={settings.vat_bps / 100} required /></Field>
          <Field label="Time zone"><input className="control" name="timezone" defaultValue={settings.timezone} list="time-zones" required />
            <datalist id="time-zones">{["UTC", ...Intl.supportedValuesOf("timeZone")].map((zone) => <option key={zone} value={zone} />)}</datalist>
          </Field>
          <Field label="Regional formatting"><select className="control" name="locale" defaultValue={settings.locale}>
            <option value="en">English</option><option value="ro">Română</option><option value="de">Deutsch</option>
          </select></Field>
          <Field label="Brand color"><input className="control max-w-24" name="brand_color" type="color" defaultValue={settings.brand_color} /></Field>
        </div>
        <ScheduleFields schedule={settings.opening_hours} label="Opening hours" />
        <h2 className="border-t border-border pt-4 font-semibold">Document templates</h2>
        <Field label="Default quotation terms"><textarea className="control min-h-24" name="quote_terms" defaultValue={settings.quote_terms} maxLength={8000} /></Field>
        <Field label="Default warranty terms"><textarea className="control min-h-24" name="warranty_terms" defaultValue={settings.warranty_terms} maxLength={8000} /></Field>
        <h2 className="border-t border-border pt-4 font-semibold">Public booking</h2>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="booking_enabled" defaultChecked={settings.booking_settings.enabled === true} />Accept online requests
        </label>
        <Field label="Booking headline"><input className="control" name="booking_headline" defaultValue={settings.booking_settings.headline ?? ""} maxLength={140} /></Field>
        <Field label="Booking description"><textarea className="control min-h-20" name="booking_description" defaultValue={settings.booking_settings.description ?? ""} maxLength={8000} /></Field>
        {settings.booking_settings.enabled && <Link href={`/book/${slug}`} className="inline-block text-sm text-primary hover:underline">Open booking page</Link>}
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-t border-border pt-4">
          <h2 className="font-semibold">Email preferences</h2>
          <Link className="text-sm text-primary hover:underline" href={`/${slug}/settings/delivery`}>Delivery history</Link>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">{Object.entries(notificationEvents).map(([key, label]) => <label key={key} className="flex items-center gap-2 text-sm">
          <input type="checkbox" name={key} defaultChecked={settings.notification_preferences[key] === true} />{label}
        </label>)}</div>
        <Field label="Public review URL"><input className="control" name="review_url" type="url" defaultValue={settings.notification_preferences.review_url ?? ""} maxLength={1000} /></Field>
      </RecordForm></div>
    </div>
  </>
}
