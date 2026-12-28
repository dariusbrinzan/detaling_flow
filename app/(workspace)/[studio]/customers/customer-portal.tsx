import Link from "next/link"
import { RecordForm } from "@/components/record-form"
import { Section } from "@/components/records"
import { dateTime } from "@/lib/format"
import { requireStudio } from "@/lib/workspace"
import { managePortal } from "./portal-actions"

export async function CustomerPortal({ slug, id }: { slug: string; id: string }) {
  const { db, studio } = await requireStudio(slug)
  const { data, error } = await db.from("customer_portal_links").select("token, expires_at").eq("studio_id", studio.id)
    .eq("customer_id", id).is("revoked_at", null).gt("expires_at", new Date().toISOString()).maybeSingle()
  if (error) throw new Error("Unable to load the customer portal link", { cause: error })
  const path = data ? `/portal/${data.token}` : null
  const link = path && process.env.APP_URL ? new URL(path, process.env.APP_URL).toString() : path

  return <Section title="Customer portal">
    {data && path && <div className="mb-3 space-y-2 text-sm">
      <label className="field">Secure portal link<input value={link ?? ""} readOnly className="control" /></label>
      <p className="text-muted-foreground">Expires {dateTime(data.expires_at, studio.timezone, studio.locale)}.</p>
      <Link href={path} className="text-primary hover:underline" target="_blank" rel="noreferrer">Open customer portal</Link>
    </div>}
    <div className="flex flex-wrap gap-2">
      <RecordForm compact action={managePortal.bind(null, slug, id, true)} label={data ? "Replace portal link" : "Create portal link"} />
      {data && <RecordForm compact action={managePortal.bind(null, slug, id, false)} label="Revoke portal link" />}
    </div>
  </Section>
}
