import { getTranslation } from "@/lib/translate-server"
import Link from "next/link"
import { notFound } from "next/navigation"
import QRCode from "qrcode"
import { Download, ExternalLink } from "lucide-react"
import { RecordForm } from "@/components/record-form"
import { Heading, Section } from "@/components/records"
import { Button } from "@/components/ui/button"
import { localDateTime } from "@/lib/calendar"
import { warrantyStatus, warrantyTypes, type Warranty } from "@/lib/documents/warranty"
import { statusLabel } from "@/lib/format"
import { identifier } from "@/lib/forms"
import { requireStudio } from "@/lib/workspace"
import { issueWarranty, revokeWarranty } from "../actions"
import { WarrantyForm } from "../warranty-form"

export default async function WarrantyPage({ params, searchParams }: {
  params: Promise<{ studio: string; id: string }>
  searchParams: Promise<{ vehicle?: string }>
}) {
  const t = await getTranslation()
  const { studio: slug, id } = await params
  const { studio, db, role } = await requireStudio(slug)
  const back = { href: `/${slug}/warranties`, label: "Warranties" }
  const today = localDateTime(new Date(), studio.timezone).slice(0, 10)

  if (id === "new") {
    if (role === "detailer") notFound()
    const { vehicle } = await searchParams
    const [customers, vehicles, staff, settings] = await Promise.all([
      db.from("customers").select("id, full_name").eq("studio_id", studio.id).is("archived_at", null).order("full_name"),
      db.from("vehicles").select("id, customer_id, make, model, plate").eq("studio_id", studio.id).order("make").order("model"),
      db.from("memberships").select("display_name").eq("studio_id", studio.id).order("display_name"),
      db.from("studios").select("warranty_terms").eq("id", studio.id).single(),
    ])
    const error = customers.error || vehicles.error || staff.error || settings.error
    if (error) throw new Error("Unable to load warranty form", { cause: error })
    const owners = new Set(customers.data?.map((customer) => customer.id))
    const eligible = vehicles.data?.filter((entry) => owners.has(entry.customer_id)) ?? []
    return <><Heading title={t("Issue warranty")} back={back} />
      <div className="panel max-w-3xl p-5">
        {eligible.length ? <WarrantyForm action={issueWarranty.bind(null, slug)} customers={customers.data ?? []} vehicles={eligible}
          staff={staff.data?.map((employee) => employee.display_name) ?? []} terms={settings.data?.warranty_terms ?? ""} today={today} vehicleId={vehicle} />
          : <Link className="text-sm text-primary hover:underline" href={`/${slug}/vehicles/new`}>{t("Register a vehicle for an active customer first")}</Link>}
      </div>
    </>
  }

  if (!identifier.safeParse(id).success) notFound()
  const { data, error } = await db.from("warranties").select("*").eq("studio_id", studio.id).eq("id", id).maybeSingle()
  if (error) throw new Error("Unable to load the warranty", { cause: error })
  if (!data) notFound()
  const warranty = data as Warranty
  const path = `/verify/${warranty.public_token}`
  const publicLink = process.env.APP_URL ? new URL(path, process.env.APP_URL).toString() : path
  const qr = process.env.APP_URL ? await QRCode.toDataURL(publicLink, { margin: 1, width: 144 }) : null
  const rows = {
    Customer: warranty.recipient.customer, Vehicle: [warranty.recipient.make, warranty.recipient.model, warranty.recipient.plate].filter(Boolean).join(" · "),
    Type: t(warrantyTypes[warranty.type]), Manufacturer: warranty.manufacturer, Product: warranty.product,
    "Batch or serial number": warranty.batch, "Installation date": warranty.installed_on, Expiration: warranty.expires_on,
    "Recommended maintenance": warranty.maintenance_on, Installer: warranty.installer,
  }

  return <>
    <Heading title={t("Warranty W-{0}", warranty.number)} description={t(statusLabel(warrantyStatus(warranty, today)))} back={back}
      action={<Button asChild variant="outline"><a href={`/${slug}/warranties/${id}/pdf`}><Download />{t("Download certificate")}</a></Button>} />
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
      <Section title={t("Coverage details")}>
        <dl className="grid grid-cols-2 gap-4 text-sm">
          {Object.entries(rows).map(([label, value]) => <div key={label}><dt className="text-muted-foreground">{t(label)}</dt><dd className="font-medium">{value || "—"}</dd></div>)}
        </dl>
        <dl className="mt-4 space-y-3 border-t border-border pt-4 text-sm">
          <div><dt className="font-medium">{t("Protected panels")}</dt><dd className="whitespace-pre-wrap">{warranty.panels}</dd></div>
          <div><dt className="font-medium">{t("Warranty terms")}</dt><dd className="whitespace-pre-wrap">{warranty.terms || "—"}</dd></div>
          <div><dt className="font-medium">{t("Maintenance requirements")}</dt><dd className="whitespace-pre-wrap">{warranty.maintenance_requirements || "—"}</dd></div>
        </dl>
      </Section>
      <div className="space-y-4">
        <Section title={t("Certificate verification")}>
          {qr && <img className="mb-3 rounded-lg border border-border bg-white" src={qr} alt={t("QR code for public warranty verification")} width={144} height={144} />}
          <label className="field">{t("Public verification link")}<input className="control" readOnly value={publicLink} /></label>
          <Link className="mt-3 inline-flex items-center gap-2 text-sm text-primary hover:underline" target="_blank" rel="noreferrer" href={path}>{t("Open verification")}{" "}<ExternalLink className="size-3.5" /></Link>
        </Section>
        {!warranty.revoked_at && (role === "owner" || role === "manager") && <Section title={t("Revoke coverage")}>
          <RecordForm danger action={revokeWarranty.bind(null, slug, id)} label={t("Revoke warranty")}>
            <label className="flex items-start gap-2 text-sm"><input name="confirm" type="checkbox" className="mt-0.5" required />{t("Confirm permanent revocation of this certificate.")}</label>
          </RecordForm>
        </Section>}
      </div>
    </div>
  </>
}
