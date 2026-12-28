import { getTranslation } from "@/lib/translate-server"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Field, RecordForm } from "@/components/record-form"
import { Heading, Section } from "@/components/records"
import { getEntitlements } from "@/lib/billing/server"
import { requireStudio } from "@/lib/workspace"
import { saveLocation } from "./actions"

export default async function Locations({ params }: { params: Promise<{ studio: string }> }) {
  const t = await getTranslation()
  const { studio: slug } = await params
  const { studio, role, db } = await requireStudio(slug)
  if (role !== "owner" && role !== "manager") notFound()
  const [records, plan] = await Promise.all([
    db.from("locations").select("id, name, address").eq("studio_id", studio.id).order("name"),
    getEntitlements(slug),
  ])
  if (records.error) throw new Error("Unable to load studio locations", { cause: records.error })
  const locations = records.data ?? []
  return <>
    <Heading title={t("Business locations")} description={t("Assign a location to appointments and work orders.")}
      back={{ href: `/${slug}/settings`, label: "Settings" }} />
    <div className="grid items-start gap-4 xl:grid-cols-2">
      {locations.map((location) => <Section key={location.id} title={location.name}>
        <RecordForm compact action={saveLocation.bind(null, slug, location.id)} label={t("Save location")}>
          <Field label={t("Location name")}><input className="control" name="name" defaultValue={location.name} maxLength={120} required /></Field>
          <Field label={t("Address")}><input className="control" name="address" defaultValue={location.address ?? ""} maxLength={300} /></Field>
        </RecordForm>
      </Section>)}
      <Section title={t("Add location")}>
        {plan.business || (plan.core && !locations.length) ?
          <RecordForm action={saveLocation.bind(null, slug, null)} label={t("Add location")}>
            <Field label={t("Location name")}><input className="control" name="name" maxLength={120} required /></Field>
            <Field label={t("Address")}><input className="control" name="address" maxLength={300} /></Field>
          </RecordForm> : <Link className="text-sm text-primary hover:underline" href={`/${slug}/billing`}>{t("View plans for additional locations")}</Link>}
      </Section>
    </div>
  </>
}
