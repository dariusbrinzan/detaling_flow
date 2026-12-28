import { getTranslation } from "@/lib/translate-server"
import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { BadgeCheck } from "lucide-react"
import { allowRequest } from "@/lib/security/rate-limit"
import { adminClient } from "@/lib/supabase/admin"
import { warrantyTypes, type WarrantyType } from "@/lib/documents/warranty"
import { statusLabel } from "@/lib/format"
import { identifier } from "@/lib/forms"

export const metadata: Metadata = { title: "Verify a warranty", referrer: "no-referrer", robots: "noindex, nofollow" }

export default async function VerifyWarranty({ params }: { params: Promise<{ token: string }> }) {
  const t = await getTranslation()
  const { token } = await params
  if (!identifier.safeParse(token).success || !(await allowRequest("warranty-view", 120, 60))) notFound()
  const { data, error } = await adminClient().rpc("verify_warranty", { link_token: token })
  if (error) throw new Error("Unable to verify the warranty", { cause: error })
  if (!data) notFound()

  const details = {
    Vehicle: [data.vehicle.make, data.vehicle.model].filter(Boolean).join(" "),
    Coverage: t(warrantyTypes[data.type as WarrantyType]),
    Product: `${data.manufacturer} · ${data.product}`,
    Installed: data.installed_on,
    Expires: data.expires_on,
    "Recommended maintenance": data.maintenance_on ?? "—",
  }
  return <main className="mx-auto max-w-xl px-4 py-8 sm:py-12">
    <div className="panel p-5 sm:p-7">
      <p className="text-sm font-semibold text-primary">{data.studio}</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">{t("Warranty W-")}{data.number}</h1>
      <p className="my-4 inline-flex items-center gap-2 rounded-lg bg-muted px-3 py-2 text-sm font-medium">
        {data.status === "active" && <BadgeCheck className="size-4 text-emerald-600 dark:text-emerald-300" />}
        {t(statusLabel(data.status))}
      </p>
      <dl className="grid grid-cols-2 gap-4 text-sm">
        {Object.entries(details).map(([label, value]) => <div key={label}><dt className="text-muted-foreground">{t(label)}</dt><dd>{value || "—"}</dd></div>)}
      </dl>
    </div>
  </main>
}
