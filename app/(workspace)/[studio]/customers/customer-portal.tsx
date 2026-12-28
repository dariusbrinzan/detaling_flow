import { getTranslation } from "@/lib/translate-server"
import Link from "next/link"
import { RecordForm } from "@/components/record-form"
import { Section } from "@/components/records"
import { dateTime } from "@/lib/format"
import { requireStudio } from "@/lib/workspace"
import { managePortal } from "./portal-actions"

export async function CustomerPortal({ slug, id }: { slug: string; id: string }) {
  const t = await getTranslation()
  const { db, studio } = await requireStudio(slug)
  const { data, error } = await db.from("customer_portal_links").select("token, expires_at").eq("studio_id", studio.id)
    .eq("customer_id", id).is("revoked_at", null).gt("expires_at", new Date().toISOString()).maybeSingle()
  if (error) throw new Error("Unable to load the customer portal link", { cause: error })
  const path = data ? `/portal/${data.token}` : null
  const link = path && process.env.APP_URL ? new URL(path, process.env.APP_URL).toString() : path

  return <Section title={t("Customer portal")}>
    {data && path && <div className="mb-3 space-y-2 text-sm">
      <label className="field">{t("Secure portal link")}<input value={link ?? ""} readOnly className="control" /></label>
      <p className="text-muted-foreground">{t("Expires")}{" "}{dateTime(data.expires_at, studio.timezone, studio.locale)}.</p>
      <Link href={path} className="text-primary hover:underline" target="_blank" rel="noreferrer">{t("Open customer portal")}</Link>
    </div>}
    <div className="flex flex-wrap gap-2">
      <RecordForm compact action={managePortal.bind(null, slug, id, true)} label={data ? t("Replace portal link") : t("Create portal link")} />
      {data && <RecordForm compact action={managePortal.bind(null, slug, id, false)} label={t("Revoke portal link")} />}
    </div>
  </Section>
}
