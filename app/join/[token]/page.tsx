import { getTranslation } from "@/lib/translate-server"
import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { RecordForm } from "@/components/record-form"
import { Button } from "@/components/ui/button"
import { identifier } from "@/lib/forms"
import { supabaseConfig } from "@/lib/supabase/env"
import { serverClient } from "@/lib/supabase/server"
import { accept } from "./actions"

export const metadata: Metadata = { title: "Join a studio", referrer: "no-referrer", robots: "noindex, nofollow" }

export default async function Join({ params }: { params: Promise<{ token: string }> }) {
  const t = await getTranslation()
  const { token } = await params
  if (!identifier.safeParse(token).success || !supabaseConfig()) notFound()
  const db = await serverClient()
  const { data } = await db.auth.getClaims()

  return <main className="mx-auto max-w-lg px-4 py-10"><div className="panel space-y-4 p-6">
    <h1 className="text-2xl font-semibold">{t("Join your studio")}</h1>
    <p className="text-sm text-muted-foreground">{t("Use the verified email address the studio invited.")}</p>
    {data?.claims.sub ? <RecordForm action={accept.bind(null, token)} label={t("Accept invitation")} />
      : <Button asChild><Link href={`/sign-in?next=${encodeURIComponent(`/join/${token}`)}`}>{t("Sign in to continue")}</Link></Button>}
  </div></main>
}
